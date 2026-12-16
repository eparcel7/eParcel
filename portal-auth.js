const modal = document.getElementById("loginModal");
const modalBox = modal?.querySelector(".modalbox");

function showMessage(message, isError = true) {
  const el = document.getElementById("pinLoginMessage");
  if (!el) return;
  el.textContent = message;
  el.style.color = isError ? "#a32616" : "#236b35";
}

function loadPhonePicker() {
  if (window.intlTelInput) return Promise.resolve(window.intlTelInput);
  return new Promise((resolve, reject) => {
    let css = document.querySelector('link[data-phone-picker-css]');
    if (!css) {
      css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "https://cdn.jsdelivr.net/npm/intl-tel-input@29.5.13/dist/css/intlTelInput.min.css";
      css.dataset.phonePickerCss = "true";
      document.head.appendChild(css);
    }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/intl-tel-input@29.5.13/dist/js/intlTelInput.min.js";
    script.onload = () => window.intlTelInput ? resolve(window.intlTelInput) : reject(new Error("Phone picker did not initialize"));
    script.onerror = () => reject(new Error("Phone picker library could not load"));
    document.head.appendChild(script);
  });
}

function renderLogin() {
  if (!modalBox) return;
  modalBox.innerHTML = `
    <button class="close" id="pinLoginClose" aria-label="Close">×</button>
    <div class="eyebrow">eParcel secure portal</div>
    <h2 id="loginTitle">Welcome to eParcel.</h2>
    <p class="muted">Login using your registered mobile number and 6-digit PIN.</p>
    <form id="pinLoginForm" autocomplete="on">
      <div class="field">
        <label for="pinLoginMobile">Mobile number</label>
        <input id="pinLoginMobile" type="tel" inputmode="numeric" autocomplete="username" maxlength="15" placeholder="10-digit mobile number" required>
      </div>
      <div class="field">
        <label for="pinLoginPin">6-digit PIN</label>
        <input id="pinLoginPin" type="password" inputmode="numeric" autocomplete="current-password" pattern="[0-9]{6}" minlength="6" maxlength="6" placeholder="Enter 6-digit PIN" required>
      </div>
      <p id="pinLoginMessage" role="status" aria-live="polite" style="font-size:13px;line-height:1.5;min-height:20px"></p>
      <button class="btn dark" id="pinLoginSubmit" type="submit" style="width:100%">Login securely</button>
    </form>
    <div class="notice" style="margin-top:16px">Access is created and assigned by eParcel Admin. New users cannot select their own role. If you need an account or have forgotten your PIN, contact eParcel Admin.</div>
    <div class="portal-footer"><button class="btn outline" id="pinLoginCloseBottom" type="button">Close</button></div>
  `;

  const phoneInput = document.getElementById("pinLoginMobile");
  const pickerStyle = document.createElement("style");
  pickerStyle.textContent = ".iti{width:100%;display:block}.iti input{width:100%}";
  document.head.appendChild(pickerStyle);
  phoneInput.placeholder = "Mobile number (India +91)";
  phoneInput.maxLength = 20;
  const phonePickerPromise = loadPhonePicker().then((intlTelInput) => {
    const picker = intlTelInput(phoneInput, {
      initialCountry: "in",
      preferredCountries: ["in"],
      separateDialCode: true,
      nationalMode: true,
      allowDropdown: true,
      countrySearch: true,
      loadUtils: () => import("https://cdn.jsdelivr.net/npm/intl-tel-input@29.5.13/dist/js/utils.js")
    });
    phoneInput.placeholder = "Enter mobile number";
    return picker;
  }).catch((error) => {
    console.error("eParcel country picker load error:", error);
    showMessage("Country list load nahi hui. Internet connection check karke page reload karein.");
    return null;
  });

  const close = () => modal.classList.remove("show");
  document.getElementById("pinLoginClose").addEventListener("click", close);
  document.getElementById("pinLoginCloseBottom").addEventListener("click", close);

  document.getElementById("pinLoginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const phoneValue = document.getElementById("pinLoginMobile").value.trim();
    let mobile = "";
    try {
      const phoneIti = await phonePickerPromise;
      if (!phoneIti) return showMessage("Country code selector load nahi hua. Page reload karein.");
      if (phoneIti.promise) await phoneIti.promise;
      mobile = phoneIti.getNumber().replace(/\D/g, "");
    } catch (phoneError) {
      console.error("Phone number parsing error:", phoneError);
      return showMessage("Mobile number aur country code check karein.");
    }
    const pin = document.getElementById("pinLoginPin").value;
    const submit = document.getElementById("pinLoginSubmit");
    if (!mobile || mobile.length < 7 || mobile.length > 15) return showMessage("Please enter a valid international mobile number.");
    if (!/^\d{6}$/.test(pin)) return showMessage("PIN must contain exactly 6 digits.");

    const firebase = window.eParcelFirebase;
    if (!firebase?.auth || !firebase?.db) {
      return showMessage("Secure login is not ready yet. Please try again in a moment.");
    }

    submit.disabled = true;
    submit.textContent = "Checking...";
    showMessage("", false);
    try {
      const [{ signInWithEmailAndPassword, signOut }, { doc, getDoc }] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js")
      ]);
      const internalLoginId = mobile + "@login.eparcel.invalid";
      const credential = await signInWithEmailAndPassword(firebase.auth, internalLoginId, pin);
      const profileSnap = await getDoc(doc(firebase.db, "Users", credential.user.uid));
      if (!profileSnap.exists()) {
        console.error("eParcel profile document missing:", {
          projectId: firebase.app?.options?.projectId || "unknown",
          uid: credential.user.uid,
          expectedPath: "Users/" + credential.user.uid
        });
        await signOut(firebase.auth);
        showMessage("Profile missing in Firebase project " + (firebase.app?.options?.projectId || "unknown") + ". Signed-in UID: " + credential.user.uid + ". Firestore path required: Users/" + credential.user.uid + ".");
        return;
      }

      const profile = profileSnap.data();
      const roleLabels = {
        super_admin: "Super Admin",
        franchise: "Franchise",
        customer: "Customer",
        sales_executive: "Sales Executive"
      };
      if (profile.active === false) {
        await signOut(firebase.auth);
        showMessage("Your account is inactive. Please contact eParcel Admin.");
        return;
      }

      const roleLabel = roleLabels[profile.role];
      if (!roleLabel) {
        await signOut(firebase.auth);
        showMessage("Your account role is not valid. Please contact eParcel Admin.");
        return;
      }

      modalBox.innerHTML = `
        <div class="eyebrow">eParcel secure portal</div>
        <h2>Login successful</h2>
        <p class="muted">Welcome ${String(profile.displayName || roleLabel).replace(/[&<>"]/g, "")}.</p>
        <div class="portal-status"><span>VERIFIED ROLE</span> ${roleLabel}</div>
        <div class="notice">Your account is authenticated. Role-based dashboard and private booking features will be enabled after their access modules and Firestore rules are tested.</div>
        <div class="portal-footer"><button class="btn dark" id="pinLogout" type="button">Logout</button><button class="btn outline" id="pinDone" type="button">Close</button></div>
      `;
      document.getElementById("pinLogout").addEventListener("click", async () => {
        await signOut(firebase.auth);
        close();
        renderLogin();
      });
      document.getElementById("pinDone").addEventListener("click", close);
    } catch (error) {
      const code = error?.code || "";
      if (["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password"].includes(code)) {
        showMessage("Mobile number ya PIN galat hai, ya account abhi create nahi hua.");
      } else if (code === "auth/too-many-requests") {
        showMessage("Bahut attempts ho gaye. Thodi der baad dobara try karein.");
      } else {
        const safeCode = code || "unknown-error";
        showMessage("Login error: " + safeCode + ". Screenshot bhejein; PIN share na karein.");
        console.error("eParcel login error:", code, error);
      }
    } finally {
      const currentSubmit = document.getElementById("pinLoginSubmit");
      if (currentSubmit) {
        currentSubmit.disabled = false;
        currentSubmit.textContent = "Login securely";
      }
    }
  });
}

if (modalBox) {
  renderLogin();
  window.addEventListener("eparcel-firebase-ready", () => {
    console.info("eParcel PIN login is connected to Firebase Authentication.");
  });
}

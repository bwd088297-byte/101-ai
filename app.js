
// إعدادات Supabase
const SUPABASE_URL = "https://cbyqidwypjapkbekopxz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_B7sUPo3ydG_B3xMyKCy3CQ_WXRjO9wC";

const $ = (id) => document.getElementById(id);

let isSignUp = false;
let supabaseClient = null;

// الاتصال بـ Supabase
if (
  window.supabase &&
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_ANON_KEY.startsWith("PASTE_")
) {
  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  );
}

// رسائل الحساب
function showMessage(message, good = false) {
  $("authMessage").textContent = message;
  $("authMessage").style.color = good ? "#7ee0b2" : "#ffb7b7";
}

// إظهار المحادثة
function showChat() {
  $("authView").classList.add("hidden");
  $("chatView").classList.remove("hidden");
}

// إظهار تسجيل الدخول
function showAuth() {
  $("chatView").classList.add("hidden");
  $("authView").classList.remove("hidden");
}

// التبديل بين إنشاء حساب وتسجيل الدخول
$("toggleAuth").addEventListener("click", () => {
  isSignUp = !isSignUp;

  $("authTitle").textContent = isSignUp
    ? "إنشاء حساب"
    : "تسجيل الدخول";

  $("authButton").textContent = isSignUp
    ? "إنشاء الحساب"
    : "تسجيل الدخول";

  $("toggleAuth").textContent = isSignUp
    ? "لديك حساب؟ تسجيل الدخول"
    : "إنشاء حساب جديد";

  showMessage("");
});

// تسجيل الدخول وإنشاء الحساب
$("authButton").addEventListener("click", async () => {
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!email || password.length < 6) {
    return showMessage(
      "أدخل بريدك الإلكتروني وكلمة مرور من 6 أحرف على الأقل."
    );
  }

  if (!supabaseClient) {
    return showMessage("تعذر الاتصال بـ Supabase.");
  }

  const method = isSignUp
    ? "signUp"
    : "signInWithPassword";

  const { data, error } = await supabaseClient.auth[method]({
    email,
    password
  });

  if (error) return showMessage(error.message);

  if (isSignUp && !data.session) {
    return showMessage(
      "تم إنشاء الحساب. افحص بريدك لتأكيده.",
      true
    );
  }

  showChat();
});

// تسجيل الخروج
$("signOut").addEventListener("click", async () => {
  if (supabaseClient) {
    await supabaseClient.auth.signOut();
  }

  showAuth();
});

// محادثة جديدة
$("newChat").addEventListener("click", () => {
  $("messages").innerHTML = "";
  addBubble("مرحباً! اكتب سؤالك للبدء.", false);
});

// إضافة رسالة للمحادثة
function addBubble(text, isUser) {
  const bubble = document.createElement("div");

  bubble.className =
    "bubble " + (isUser ? "user-bubble" : "assistant-bubble");

  bubble.textContent = text;

  $("messages").appendChild(bubble);

  $("messages").scrollTop = $("messages").scrollHeight;
}

// إرسال الرسالة إلى Gemini
$("chatForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const prompt = $("prompt").value.trim();

  if (!prompt) return;

  if (!supabaseClient) {
    addBubble("تعذر الاتصال بقاعدة البيانات.", false);
    return;
  }

  addBubble(prompt, true);

  $("prompt").value = "";

  const loading = document.createElement("div");
  loading.className = "bubble assistant-bubble";
  loading.textContent = "جاري التفكير...";

  $("messages").appendChild(loading);

  $("messages").scrollTop = $("messages").scrollHeight;

  try {
    const { data, error } =
      await supabaseClient.functions.invoke("hyper-responder", {
        body: {
          message: prompt
        }
      });

    loading.remove();

    if (error) throw error;

    addBubble(
      data?.reply || "لم يصل رد من Gemini.",
      false
    );

  } catch (error) {
    loading.remove();

    addBubble(
      "حدث خطأ أثناء الاتصال: " +
      (error.message || "حاول مرة أخرى"),
      false
    );
  }
});

// استعادة جلسة المستخدم
if (supabaseClient) {
  supabaseClient.auth.getSession().then(({ data }) => {
    if (data.session) {
      showChat();
    }
  });
}

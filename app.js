
// إعدادات Supabase
const SUPABASE_URL = "https://cbyqidwypjapkbekopxz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_B7sUPo3ydG_B3xMyKCy3CQ_WXRjO9wC";

const $ = (id) => document.getElementById(id);

let isSignUp = false;
let supabaseClient = null;
let currentUser = null;
let currentConversation = null;

// الاتصال بـ Supabase
if (window.supabase) {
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

// إظهار الواجهة
function showChat() {
  $("authView").classList.add("hidden");
  $("chatView").classList.remove("hidden");
}

function showAuth() {
  $("chatView").classList.add("hidden");
  $("authView").classList.remove("hidden");
}

// إنشاء فقاعة رسالة
function addBubble(text, isUser) {
  const bubble = document.createElement("div");
  bubble.className = "bubble " + (isUser ? "user-bubble" : "assistant-bubble");
  bubble.textContent = text;
  $("messages").appendChild(bubble);
  $("messages").scrollTop = $("messages").scrollHeight;
}

// حفظ رسالة في قاعدة البيانات
async function saveMessage(role, content) {
  if (!currentConversation) return;

  const { error } = await supabaseClient
    .from("messages")
    .insert({
      conversation_id: currentConversation,
      role,
      content
    });

  if (error) {
    console.error("خطأ حفظ الرسالة:", error);
    addBubble("تعذر حفظ الرسالة في السجل.", false);
  }
}

// إنشاء محادثة جديدة
async function createConversation(title = "محادثة جديدة") {
  const { data, error } = await supabaseClient
    .from("conversations")
    .insert({
      user_id: currentUser.id,
      title
    })
    .select("id")
    .single();

  if (error) {
    console.error(error);
    addBubble("تعذر إنشاء محادثة جديدة.", false);
    return null;
  }

  currentConversation = data.id;
  return data.id;
}

// فتح محادثة سابقة
async function openConversation(id) {
  currentConversation = id;
  $("messages").innerHTML = "";

  const { data, error } = await supabaseClient
    .from("messages")
    .select("role, content")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true });

  if (error) {
    addBubble("تعذر تحميل المحادثة.", false);
    return;
  }

  data.forEach((message) => {
    addBubble(message.content, message.role === "user");
  });
}

// تحميل قائمة المحادثات
async function loadConversations() {
  const { data, error } = await supabaseClient
    .from("conversations")
    .select("id, title, created_at")
    .eq("user_id", currentUser.id)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("تعذر تحميل المحادثات:", error);
    return;
  }

  const list = $("chatHistory");
  if (!list) return;

  list.innerHTML = "";

  data.forEach((conversation) => {
    const item = document.createElement("button");
    item.className = "history-item";
    item.textContent = conversation.title;
    item.addEventListener("click", () => {
      openConversation(conversation.id);
    });
    list.appendChild(item);
  });
}

// محادثة جديدة
$("newChat").addEventListener("click", async () => {
  $("messages").innerHTML = "";
  currentConversation = null;
  await createConversation();
  addBubble("مرحباً! اكتب سؤالك للبدء.", false);
  await loadConversations();
});

// التبديل بين إنشاء حساب وتسجيل الدخول
$("toggleAuth").addEventListener("click", () => {
  isSignUp = !isSignUp;

  $("authTitle").textContent = isSignUp ? "إنشاء حساب" : "تسجيل الدخول";
  $("authButton").textContent = isSignUp ? "إنشاء الحساب" : "تسجيل الدخول";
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
    return showMessage("أدخل بريدك الإلكتروني وكلمة مرور من 6 أحرف على الأقل.");
  }

  if (!supabaseClient) {
    return showMessage("تعذر الاتصال بـ Supabase.");
  }

  const method = isSignUp ? "signUp" : "signInWithPassword";

  const { data, error } = await supabaseClient.auth[method]({
    email,
    password
  });

  if (error) return showMessage(error.message);

  if (isSignUp && !data.session) {
    return showMessage("تم إنشاء الحساب. افحص بريدك لتأكيده.", true);
  }

  currentUser = data.user;
  showChat();
  await loadConversations();

  if (!currentConversation) {
    await createConversation();
  }
});

// تسجيل الخروج
$("signOut").addEventListener("click", async () => {
  await supabaseClient.auth.signOut();
  currentUser = null;
  currentConversation = null;
  showAuth();
});

// إرسال الرسالة
$("chatForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const prompt = $("prompt").value.trim();
  if (!prompt) return;

  if (!currentUser) {
    addBubble("سجل الدخول أولاً.", false);
    return;
  }

  if (!currentConversation) {
    const created = await createConversation(prompt.slice(0, 50));
    if (!created) return;
  }

  addBubble(prompt, true);
  $("prompt").value = "";

  await saveMessage("user", prompt);

  const loading = document.createElement("div");
  loading.className = "bubble assistant-bubble";
  loading.textContent = "جاري التفكير...";
  $("messages").appendChild(loading);

  try {
    const { data, error } = await supabaseClient.functions.invoke(
      "hyper-responder",
      { body: { message: prompt } }
    );

    loading.remove();
    if (error) throw error;

    const reply = data?.reply || "لم يصل رد من Gemini.";
    addBubble(reply, false);
    await saveMessage("assistant", reply);

    await supabaseClient
      .from("conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", currentConversation);

    await loadConversations();

  } catch (error) {
    loading.remove();
    addBubble(
      "حدث خطأ أثناء الاتصال: " + (error.message || "حاول مرة أخرى"),
      false
    );
  }
});

// استعادة جلسة المستخدم
async function restoreSession() {
  if (!supabaseClient) return;

  const { data, error } = await supabaseClient.auth.getSession();

  if (error || !data.session) return;

  currentUser = data.session.user;
  showChat();
  await loadConversations();

  const { data: latest } = await supabaseClient
    .from("conversations")
    .select("id")
    .eq("user_id", currentUser.id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latest) {
    await openConversation(latest.id);
  } else {
    await createConversation();
    addBubble("مرحباً! اكتب سؤالك للبدء.", false);
  }
}

restoreSession();

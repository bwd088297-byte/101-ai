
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

// قراءة الردود بصوت
function speakText(text, button) {
  if (!("speechSynthesis" in window)) {
    $("voiceStatus").textContent = "المتصفح لا يدعم القراءة الصوتية.";
    return;
  }

  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();

    document.querySelectorAll(".speak-button").forEach((b) => {
      b.textContent = "🔊";
    });

    if (button) button.textContent = "🔊";
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ar-IQ";
  utterance.rate = 1;
  utterance.pitch = 1;

  utterance.onstart = () => {
    if (button) button.textContent = "⏹";
    $("voiceStatus").textContent = "جاري قراءة الرد...";
  };

  utterance.onend = () => {
    document.querySelectorAll(".speak-button").forEach((b) => {
      b.textContent = "🔊";
    });
    $("voiceStatus").textContent = "اضغط على المايك للتحدث";
  };

  utterance.onerror = () => {
    if (button) button.textContent = "🔊";
    $("voiceStatus").textContent = "تعذرت قراءة الرد.";
  };

  window.speechSynthesis.speak(utterance);
}

// إنشاء فقاعة رسالة
function addBubble(text, isUser) {
  const bubble = document.createElement("div");
  bubble.className = "bubble " + (isUser ? "user-bubble" : "assistant-bubble");
  bubble.textContent = text;

  if (!isUser) {
    const speakButton = document.createElement("button");
    speakButton.className = "speak-button";
    speakButton.type = "button";
    speakButton.textContent = "🔊";
    speakButton.title = "استمع إلى الرد";
    speakButton.style.cssText =
      "display:block;margin-top:10px;background:#153c25;color:#75ffb2;border:1px solid #287348;border-radius:9px;padding:7px 12px;cursor:pointer;";

    speakButton.addEventListener("click", () => {
      speakText(text, speakButton);
    });

    bubble.appendChild(speakButton);
  }

  $("messages").appendChild(bubble);
  $("messages").scrollTop = $("messages").scrollHeight;
}

// إعداد المايك والتعرف على الكلام
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

let recognition = null;
let isListening = false;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "ar-IQ";
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onstart = () => {
    isListening = true;
    $("voiceButton").classList.add("listening");
    $("voiceButton").textContent = "⏹";
    $("voiceStatus").textContent = "أستمع إليك الآن... تحدث";
  };

  recognition.onresult = (event) => {
    let transcript = "";

    for (let i = 0; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }

    $("prompt").value = transcript;
  };

  recognition.onend = () => {
    isListening = false;
    $("voiceButton").classList.remove("listening");
    $("voiceButton").textContent = "🎙";
    $("voiceStatus").textContent = "تم تحويل كلامك إلى نص.";
    $("prompt").focus();
  };

  recognition.onerror = (event) => {
    $("voiceStatus").textContent =
      event.error === "not-allowed"
        ? "اسمح للمتصفح باستخدام المايك."
        : "تعذر استخدام المايك. حاول مرة أخرى.";
  };
}

if ($("voiceButton")) {
  $("voiceButton").addEventListener("click", () => {
    if (!recognition) {
      $("voiceStatus").textContent =
        "التعرف على الصوت غير مدعوم. افتح الموقع بمتصفح Chrome.";
      return;
    }

    if (isListening) {
      recognition.stop();
    } else {
      try {
        recognition.start();
      } catch (error) {
        $("voiceStatus").textContent = "انتظر قليلاً ثم حاول مجدداً.";
      }
    }
  });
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
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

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

  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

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
  currentConversation = null;
  showChat();
  await loadConversations();

  if (!currentConversation) {
    await createConversation();
  }
});

// تسجيل الخروج
$("signOut").addEventListener("click", async () => {
  await supabaseClient.auth.signOut();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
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

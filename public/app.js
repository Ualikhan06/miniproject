$(document).ready(function () {
  const $chatBox = $("#chatBox");
  const $input = $("#messageInput");
  const $sendBtn = $("#sendBtn");
  const $typing = $("#typingIndicator");

  function scrollToBottom() {
    $chatBox.scrollTop($chatBox[0].scrollHeight);
  }

  function appendMessage(sender, text, time) {
    const t = time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const $msg = $("<div>").addClass("msg").addClass(sender).text(text);
    const $time = $("<span>").addClass("msg-time").text(t);
    $msg.append($time);
    $chatBox.append($msg);
    scrollToBottom();
  }

  function loadHistory() {
    $.ajax({
      url: "/api/history",
      method: "GET",
      success: function (data) {
        $chatBox.empty();
        if (data.history && data.history.length > 0) {
          data.history.forEach((item) => appendMessage(item.sender, item.text, item.time));
        } else {
          appendMessage("bot", "Hello! Я твой ИИ-репетитор по английскому языку. Спроси про времена, артикли или напиши предложение на английском для проверки!");
        }
      },
      error: function () {
        appendMessage("error", "Не удалось загрузить историю сообщений с сервера.");
      }
    });
  }

  function sendMessage() {
    const text = $input.val().trim();
    if (!text) return;

    appendMessage("user", text);
    $input.val("");
    $sendBtn.prop("disabled", true);
    $typing.removeClass("hidden");

    $.ajax({
      url: "/api/chat",
      method: "POST",
      contentType: "application/json",
      data: JSON.stringify({ message: text }),
      success: function (res) {
        $typing.addClass("hidden");
        $sendBtn.prop("disabled", false);
        if (res && res.reply) {
          appendMessage("bot", res.reply, res.time);
        } else {
          appendMessage("error", "Ошибка: сервер вернул пустой ответ.");
        }
      },
      error: function (xhr) {
        $typing.addClass("hidden");
        $sendBtn.prop("disabled", false);
        const msg = xhr.responseJSON?.error || "Ошибка соединения: сервер недоступен.";
        appendMessage("error", msg);
      }
    });
  }

  $("#sendBtn").on("click", sendMessage);

  $input.on("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      sendMessage();
    }
  });

  $(".chip").on("click", function () {
    $input.val($(this).text());
    sendMessage();
  });

  $("#clearBtn").on("click", function () {
    $.ajax({
      url: "/api/history",
      method: "DELETE",
      success: function () {
        $chatBox.empty();
        appendMessage("bot", "История чата очищена. Какую тему английского разберём?");
      },
      error: function () {
        $chatBox.empty();
      }
    });
  });

  if (localStorage.getItem("theme") === "dark") {
    $("body").addClass("dark");
    $("#themeBtn").text("☀️");
  }

  $("#themeBtn").on("click", function () {
    $("body").toggleClass("dark");
    const isDark = $("body").hasClass("dark");
    localStorage.setItem("theme", isDark ? "dark" : "light");
    $(this).text(isDark ? "☀️" : "🌙");
  });

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRecognition) {
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;

    $("#voiceBtn").on("click", function () {
      recognition.start();
      $input.attr("placeholder", "Говорите по-английски...");
    });

    recognition.onresult = function (event) {
      const transcript = event.results[0][0].transcript;
      $input.val(transcript);
      $input.attr("placeholder", "Напишите вопрос по грамматике или фразу на английском...");
    };

    recognition.onerror = function () {
      $input.attr("placeholder", "Напишите вопрос по грамматике или фразу на английском...");
    };
  } else {
    $("#voiceBtn").hide();
  }

  loadHistory();
});

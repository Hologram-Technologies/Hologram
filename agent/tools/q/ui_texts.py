"""The panel's own words, by language: labels, placeholders, the level names and what each lets Q do, and the
suggested questions. The kernel's view word answers them in the language the site is shown in, so the panel redraws
in place when the site's language changes. A row a language leaves out is English. Machine drafts, as Q's answers are.

Suggested questions are asked as they are written, so each must be read by Q as the same request in the same language:
gen_q.py checks that before it writes the kernel. Outside English they leave out a vault's name: Q reads a name only
after "called" or "named" yet.
"""

UI = {}
UI["en"] = dict(
    machine="Machine translation, not yet reviewed.", none="none yet",
    placeholder="How can I help with this page?", reply="Reply", levels=["Off", "Read", "Write", "Own"], notsigned="Not signed in",
    left=" left today", empty="How can I help?", emptytext="I know what's on this page and what's yours on this device. Ask, or ask me to do something.",
    private="Private to this device", voice="Talk to Q", newchat="New chat", changes="Your changes", close="Close", send="Send", ask="Ask Q",
    whatmay="What Q may do",
    levelsay=["Q answers nothing about your things.", "Q reads and explains. It changes nothing.", "Q drafts changes. You confirm each one.",
              "Q acts on its own within your limits. Deleting still asks you."],
    chips={0: ["What is HoloHub?"], 1: ["Explain this page"], 2: ["Explain this model", "Run it"], 3: ["Make a new vault called research-notes", "What is in my vaults?"],
           4: ["Explain this vault", "Delete this vault"]},
)
UI["es"] = dict(
    machine="Traducción automática, aún sin revisar.", none="ninguna todavía",
    placeholder="¿En qué te ayudo con esta página?", reply="Responder", levels=["Desactivado", "Leer", "Escribir", "Actuar"], notsigned="Sin iniciar sesión",
    left=" disponibles hoy", empty="¿En qué te ayudo?", emptytext="Sé lo que hay en esta página y lo que es tuyo en este dispositivo. Pregunta, o pídeme que haga algo.",
    private="Privado en este dispositivo", voice="Hablar con Q", newchat="Nuevo chat", changes="Tus cambios", close="Cerrar", send="Enviar", ask="Pregunta a Q",
    whatmay="Lo que Q puede hacer",
    levelsay=["Q no responde nada sobre tus cosas.", "Q lee y explica. No cambia nada.", "Q redacta cambios. Tú confirmas cada uno.",
              "Q actúa por su cuenta dentro de tus límites. Para borrar, siempre te pregunta."],
    chips={0: ["¿Qué es HoloHub?"], 1: ["Explica esta página"], 2: ["Explica este modelo", "Ejecútalo"], 3: ["Crea una nueva bóveda", "¿Qué hay en mis bóvedas?"],
           4: ["Explica esta bóveda", "Borra esta bóveda"]},
)
UI["fr"] = dict(
    machine="Traduction automatique, pas encore relue.", none="aucun pour l'instant",
    placeholder="Comment puis-je vous aider avec cette page ?", reply="Répondre", levels=["Désactivé", "Lire", "Écrire", "Agir"], notsigned="Non connecté",
    left=" restants aujourd'hui", empty="Comment puis-je vous aider ?", emptytext="Je sais ce qu'il y a sur cette page et ce qui est à vous sur cet appareil. Posez une question, ou demandez-moi de faire quelque chose.",
    private="Privé sur cet appareil", voice="Parler à Q", newchat="Nouvelle discussion", changes="Vos modifications", close="Fermer", send="Envoyer", ask="Demander à Q",
    whatmay="Ce que Q peut faire",
    levelsay=["Q ne répond rien sur vos affaires.", "Q lit et explique. Il ne change rien.", "Q prépare des modifications. Vous confirmez chacune.",
              "Q agit seul dans vos limites. Pour supprimer, il vous demande toujours."],
    chips={0: ["Qu'est-ce que HoloHub ?"], 1: ["Explique cette page"], 2: ["Explique ce modèle", "Lance-le"], 3: ["Crée un nouveau coffre", "Qu'est-ce que j'ai dans mes coffres ?"],
           4: ["Explique ce coffre", "Supprime ce coffre"]},
)
UI["de"] = dict(
    machine="Maschinelle Übersetzung, noch nicht geprüft.", none="noch keine",
    placeholder="Wie kann ich mit dieser Seite helfen?", reply="Antworten", levels=["Aus", "Lesen", "Schreiben", "Handeln"], notsigned="Nicht angemeldet",
    left=" heute übrig", empty="Wie kann ich helfen?", emptytext="Ich weiß, was auf dieser Seite steht und was auf diesem Gerät dir gehört. Frag, oder bitte mich, etwas zu tun.",
    private="Privat auf diesem Gerät", voice="Mit Q sprechen", newchat="Neuer Chat", changes="Deine Änderungen", close="Schließen", send="Senden", ask="Q fragen",
    whatmay="Was Q darf",
    levelsay=["Q sagt nichts über deine Sachen.", "Q liest und erklärt. Es ändert nichts.", "Q entwirft Änderungen. Du bestätigst jede.",
              "Q handelt selbst in deinen Grenzen. Vor dem Löschen fragt es dich immer."],
    chips={0: ["Was ist HoloHub?"], 1: ["Erkläre diese Seite"], 2: ["Erkläre dieses Modell", "Starte es"], 3: ["Erstelle einen neuen Tresor", "Was habe ich in meinen Tresoren?"],
           4: ["Erkläre diesen Tresor", "Lösche diesen Tresor"]},
)
UI["pt"] = dict(
    machine="Tradução automática, ainda não revisada.", none="nenhum ainda",
    placeholder="Como posso ajudar com esta página?", reply="Responder", levels=["Desligado", "Ler", "Escrever", "Agir"], notsigned="Sem sessão iniciada",
    left=" restantes hoje", empty="Como posso ajudar?", emptytext="Sei o que há nesta página e o que é seu neste dispositivo. Pergunte, ou peça que eu faça algo.",
    private="Privado neste dispositivo", voice="Falar com Q", newchat="Nova conversa", changes="Suas alterações", close="Fechar", send="Enviar", ask="Perguntar ao Q",
    whatmay="O que o Q pode fazer",
    levelsay=["Q não responde nada sobre suas coisas.", "Q lê e explica. Não muda nada.", "Q rascunha alterações. Você confirma cada uma.",
              "Q age sozinho dentro dos seus limites. Para apagar, sempre pergunta."],
    chips={0: ["O que é o HoloHub?"], 1: ["Descreva esta página"], 2: ["Descreva este modelo", "Executa-o"], 3: ["Cria um novo cofre", "O que eu tenho nos meus cofres?"],
           4: ["Descreva este cofre", "Apaga este cofre"]},
)
UI["it"] = dict(
    machine="Traduzione automatica, non ancora revisionata.", none="nessuno per ora",
    placeholder="Come posso aiutarti con questa pagina?", reply="Rispondi", levels=["Disattivato", "Leggere", "Scrivere", "Agire"], notsigned="Accesso non effettuato",
    left=" rimasti oggi", empty="Come posso aiutarti?", emptytext="So cosa c'è in questa pagina e cosa è tuo su questo dispositivo. Chiedi, o chiedimi di fare qualcosa.",
    private="Privato su questo dispositivo", voice="Parla con Q", newchat="Nuova chat", changes="Le tue modifiche", close="Chiudi", send="Invia", ask="Chiedi a Q",
    whatmay="Cosa può fare Q",
    levelsay=["Q non risponde nulla sulle tue cose.", "Q legge e spiega. Non cambia nulla.", "Q prepara modifiche. Tu confermi ognuna.",
              "Q agisce da solo entro i tuoi limiti. Per cancellare chiede sempre."],
    chips={0: ["Cos'è HoloHub?"], 1: ["Spiega questa pagina"], 2: ["Spiega questo modello", "Eseguilo"], 3: ["Crea un nuovo caveau", "Cosa ho nei miei caveau?"],
           4: ["Spiega questo caveau", "Cancella questo caveau"]},
)
UI["ru"] = dict(
    machine="Машинный перевод, ещё не проверен.", none="пока нет",
    placeholder="Чем помочь с этой страницей?", reply="Ответить", levels=["Выкл.", "Чтение", "Запись", "Действие"], notsigned="Вход не выполнен",
    left=" осталось сегодня", empty="Чем помочь?", emptytext="Я знаю, что на этой странице и что ваше на этом устройстве. Спросите или попросите меня что-то сделать.",
    private="Только на этом устройстве", voice="Поговорить с Q", newchat="Новый чат", changes="Ваши изменения", close="Закрыть", send="Отправить", ask="Спросить Q",
    whatmay="Что может Q",
    levelsay=["Q ничего не говорит о ваших вещах.", "Q читает и объясняет. Ничего не меняет.", "Q готовит изменения. Вы подтверждаете каждое.",
              "Q действует сам в ваших пределах. Удаление всегда спрашивает."],
    chips={0: ["Что такое HoloHub?"], 1: ["Объясни эту страницу"], 2: ["Объясни эту модель", "Запусти её"], 3: ["Создай новое хранилище", "Что у меня в хранилищах?"],
           4: ["Объясни это хранилище", "Удали это хранилище"]},
)
UI["zh"] = dict(
    machine="机器翻译，尚未审校。", none="暂无",
    placeholder="这个页面有什么我能帮忙的？", reply="回复", levels=["关闭", "读取", "撰写", "行动"], notsigned="未登录",
    left=" 今日剩余", empty="我能帮什么？", emptytext="我知道这个页面上有什么，也知道这台设备上哪些是你的。提问，或让我做点什么。",
    private="仅在此设备上", voice="与 Q 交谈", newchat="新对话", changes="你的更改", close="关闭", send="发送", ask="问 Q", whatmay="Q 可以做什么",
    levelsay=["Q 不回答关于你的东西的任何问题。", "Q 读取并解释，不做任何更改。", "Q 起草更改，每一项由你确认。", "Q 在你的限额内自行行动。删除仍会先问你。"],
    chips={0: ["HoloHub 是什么？"], 1: ["解释这个页面"], 2: ["解释这个模型", "运行它"], 3: ["新建一个保险库", "我的保险库里有什么？"], 4: ["解释这个保险库", "删除这个保险库"]},
)
UI["ja"] = dict(
    machine="機械翻訳です。まだ確認されていません。", none="まだありません",
    placeholder="このページについて何をお手伝いしましょう？", reply="返信", levels=["オフ", "読む", "書く", "任せる"], notsigned="未サインイン",
    left=" が本日の残り", empty="何をお手伝いしましょう？", emptytext="このページの内容と、このデバイス上のあなたのものを把握しています。質問するか、何かを頼んでください。",
    private="このデバイスだけで", voice="Q と話す", newchat="新しいチャット", changes="あなたの変更", close="閉じる", send="送信", ask="Q に聞く", whatmay="Q にできること",
    levelsay=["Q はあなたのものについて何も答えません。", "Q は読んで説明します。何も変えません。", "Q が変更の下書きを作り、あなたが一つずつ確認します。",
              "Q はあなたの上限の中で自分で動きます。削除は必ず確認します。"],
    chips={0: ["HoloHub とは？"], 1: ["このページを説明して"], 2: ["このモデルを説明して", "実行して"], 3: ["新しい保管庫を作って", "私の保管庫には何がある？"],
           4: ["この保管庫を説明して", "この保管庫を削除して"]},
)
UI["ko"] = dict(
    machine="기계 번역이며 아직 검토되지 않았습니다.", none="아직 없음",
    placeholder="이 페이지에서 무엇을 도와드릴까요?", reply="답장", levels=["끔", "읽기", "쓰기", "실행"], notsigned="로그인 안 됨",
    left=" 오늘 남음", empty="무엇을 도와드릴까요?", emptytext="이 페이지에 무엇이 있는지, 이 기기에서 무엇이 당신 것인지 알고 있어요. 질문하거나 무언가를 부탁하세요.",
    private="이 기기에서만", voice="Q와 대화", newchat="새 채팅", changes="내 변경 사항", close="닫기", send="보내기", ask="Q에게 묻기", whatmay="Q가 할 수 있는 일",
    levelsay=["Q는 당신의 것에 대해 아무것도 답하지 않아요.", "Q는 읽고 설명해요. 아무것도 바꾸지 않아요.", "Q가 변경 초안을 만들고, 하나씩 당신이 확인해요.",
              "Q가 한도 안에서 스스로 실행해요. 삭제는 항상 물어봐요."],
    chips={0: ["HoloHub가 뭐예요?"], 1: ["이 페이지 설명해 줘"], 2: ["이 모델 설명해 줘", "실행해 줘"], 3: ["새 보관함 만들어 줘", "내 보관함에 뭐가 있어?"],
           4: ["이 보관함 설명해 줘", "이 보관함 삭제해 줘"]},
)
UI["hi"] = dict(
    machine="मशीनी अनुवाद, अभी समीक्षा नहीं हुई।", none="अभी कोई नहीं",
    placeholder="इस पेज में मैं कैसे मदद करूँ?", reply="जवाब दें", levels=["बंद", "पढ़ना", "लिखना", "करना"], notsigned="साइन इन नहीं",
    left=" आज बाकी", empty="मैं कैसे मदद करूँ?", emptytext="मुझे पता है कि इस पेज पर क्या है और इस डिवाइस पर आपका क्या है। पूछिए, या मुझसे कुछ करने को कहिए।",
    private="सिर्फ़ इस डिवाइस पर", voice="Q से बात करें", newchat="नई चैट", changes="आपके बदलाव", close="बंद करें", send="भेजें", ask="Q से पूछें", whatmay="Q क्या कर सकता है",
    levelsay=["Q आपकी चीज़ों के बारे में कुछ नहीं बताता।", "Q पढ़ता और समझाता है। कुछ नहीं बदलता।", "Q बदलावों का मसौदा बनाता है। हर एक की पुष्टि आप करते हैं।",
              "Q आपकी सीमा में खुद काम करता है। हटाने से पहले हमेशा पूछता है।"],
    chips={0: ["HoloHub क्या है?"], 1: ["इस पेज को समझाओ"], 2: ["इस मॉडल को समझाओ", "इसे चलाओ"], 3: ["नया वॉल्ट बनाओ", "मेरे वॉल्ट में क्या है?"],
           4: ["इस वॉल्ट को समझाओ", "इस वॉल्ट को हटाओ"]},
)
UI["ar"] = dict(
    machine="ترجمة آلية، لم تُراجع بعد.", none="لا شيء بعد",
    placeholder="كيف أساعدك في هذه الصفحة؟", reply="رد", levels=["متوقف", "قراءة", "كتابة", "تصرّف"], notsigned="لم تسجّل الدخول",
    left=" متبقٍ اليوم", empty="كيف أساعدك؟", emptytext="أعرف ما في هذه الصفحة وما يخصك على هذا الجهاز. اسأل، أو اطلب مني فعل شيء.",
    private="خاص بهذا الجهاز", voice="تحدّث مع Q", newchat="محادثة جديدة", changes="تغييراتك", close="إغلاق", send="إرسال", ask="اسأل Q", whatmay="ما يمكن لـ Q فعله",
    levelsay=["لا يجيب Q بشيء عن أشيائك.", "يقرأ Q ويشرح. لا يغيّر شيئًا.", "يكتب Q مسودات التغييرات. وأنت تؤكد كل واحد.",
              "يتصرف Q وحده ضمن حدودك. ويسألك دائمًا قبل الحذف."],
    chips={0: ["ما هو HoloHub؟"], 1: ["اشرح هذه الصفحة"], 2: ["اشرح هذا النموذج", "شغّله"], 3: ["أنشئ خزنة جديدة", "ماذا يوجد في خزناتي؟"],
           4: ["اشرح هذه الخزنة", "احذف هذه الخزنة"]},
)
UI["uk"] = dict(
    machine="Машинний переклад, ще не перевірений.", none="поки немає",
    placeholder="Чим допомогти з цією сторінкою?", reply="Відповісти", levels=["Вимкнено", "Читання", "Запис", "Дія"], notsigned="Вхід не виконано",
    left=" залишилось сьогодні", empty="Чим допомогти?", emptytext="Я знаю, що на цій сторінці і що ваше на цьому пристрої. Запитайте або попросіть мене щось зробити.",
    private="Лише на цьому пристрої", voice="Поговорити з Q", newchat="Новий чат", changes="Ваші зміни", close="Закрити", send="Надіслати", ask="Запитати Q",
    whatmay="Що може Q",
    levelsay=["Q нічого не каже про ваші речі.", "Q читає і пояснює. Нічого не змінює.", "Q готує зміни. Ви підтверджуєте кожну.",
              "Q діє сам у ваших межах. Перед видаленням завжди питає."],
    chips={0: ["Що таке HoloHub?"], 1: ["Поясни цю сторінку"], 2: ["Поясни цю модель", "Запусти її"], 3: ["Створи нове сховище", "Що в моїх сховищах?"],
           4: ["Поясни це сховище", "Видали це сховище"]},
)
UI["ht"] = dict(
    machine="Tradiksyon otomatik, poko revize.", none="poko genyen",
    placeholder="Kijan m ka ede w ak paj sa a?", reply="Reponn", levels=["Etenn", "Li", "Ekri", "Aji"], notsigned="Ou poko konekte",
    left=" ki rete jodi a", empty="Kijan m ka ede w?", emptytext="Mwen konnen sa ki sou paj sa a ak sa ki pou ou sou aparèy sa a. Poze yon kesyon, oswa mande m fè yon bagay.",
    private="Prive sou aparèy sa a", voice="Pale ak Q", newchat="Nouvo konvèsasyon", changes="Chanjman ou yo", close="Fèmen", send="Voye", ask="Mande Q",
    whatmay="Sa Q ka fè",
    levelsay=["Q pa reponn anyen sou bagay ou yo.", "Q li epi li eksplike. Li pa chanje anyen.", "Q prepare chanjman. Ou konfime chak grenn.",
              "Q aji poukont li nan limit ou yo. Pou efase, li toujou mande w."],
    chips={0: ["Kisa HoloHub ye?"], 1: ["Eksplike paj sa a"], 2: ["Eksplike modèl sa a", "Lanse l"], 3: ["Kreye yon nouvo kòf", "Kisa ki nan kòf mwen yo?"],
           4: ["Eksplike kòf sa a", "Efase kòf sa a"]},
)

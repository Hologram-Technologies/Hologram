"""Everything Q says, in the twelve languages it reads. The kernel picks the language from the person's own words
(qLangOf) and answers in it; the panel's own labels (the view word) stay in English.

Markup as everywhere in Q: a blank line between paragraphs, "- " list lines, **bold**. {0}..{5} and {8} are filled by
the panel as plain text. <NAME> is the vault's name, <AMOUNT>, <LEFT> and <AFTER> are money, written by the kernel.
Where a phrase is put inside a sentence (the level, what is needed), the other languages use "label: value", so no
grammar has to bend around an inserted phrase.

Translations: written for this table by the agent that built Q, not by native speakers; a native speaker should read
each language before it is announced as supported.
"""

# Languages a native speaker has read Q's texts in (the owner, 2026-12-12: the top languages are reviewed before
# launch, the rest shown as machine translated). Q's answer says so for every other language.
REVIEWED = ["en"]
# The label both hosts show on an answer in an unreviewed language, worded as the words kernel words it.
MACHINE_LABEL = "Machine translation, not yet reviewed."

# The words kernel's languages, in its order (model/foundation/strings/tools/admit.mjs). Q matches a language by its code, so
# the order only has to be one; it is the site's so both read the same.
LANGS = ["en", "es", "fr", "de", "pt", "it", "ru", "zh", "ja", "ko", "hi", "ar", "tlh", "haw", "uk", "ht", "id", "tr", "bn", "vi", "ur",
         "fa", "th", "ta", "te", "mr", "fil", "pl", "nl", "sv", "el", "cs", "ro", "hu", "sw", "ha", "am", "he", "zh-Hant"]
# Klingon and Hawaiian have no texts of Q's own: a row is only written in a language from its published words, and
# none of Q's could be (the words session's drafts kept 44 and 127 of 183 rows, none of them Q's). Q reads both and
# answers them in English, which is reviewed, so those answers are not marked. A language with texts of its own here
# may still leave out any row: that row is English too.

T = {}

T["en"] = dict(
    lp=["nothing on your behalf yet", "read and explain only", "draft changes you confirm", "act on their own within the limits you set"],
    lpy=["nothing on your behalf yet", "read and explain only", "draft changes you confirm", "act on my own within the limits you set"],
    need={2: "drafting changes", 3: "drafting changes", 4: "acting on its own", 5: "reading your own things", "more": "more"},
    explain={
        0: "**HoloHub** is where you find, use and share open AI models, storage and compute.\n\n- **Models:** open models, each checked on this device as you fetch it\n- **Storage:** vaults that hold your files with any provider you choose\n- **Compute:** run a model and pay per use, within the limit you set\n\nOpen any of them and ask me about it.",
        1: "This is the list of **open models**. Each row is one model: its name, who made it, what it does and how often it is downloaded.\n\nType in the search field to narrow it, or open a model and ask me to explain it.",
        2: "**{0}** is a model by {1} for {2}.\n\n- **Size:** {4}\n- **Licence:** {3}\n- **Downloads:** {5}\n\nEvery file of it you fetch is checked on this device against its fingerprint before it is used. Ask me to run it, and I will, within the limit you set.",
        3: "This is **Storage**: vaults that hold your files with any provider you choose.\n\nEvery file is checked on this device when it is read back. Ask me to make you a new vault.",
        4: "**{0}** is a vault owned by {1}.\n\nIt holds {4}. Every file in it is checked on this device as it is read.",
        5: "This is **Compute**: run a model on a machine you choose and pay per use, within the limit you set.\n\nOpen a model and ask me to run it.",
        6: "**HoloHub** is where you find, use and share open AI models, storage and compute. Ask me about any page.",
        7: "You're on **Hologram**, your own computer in this browser. I'm Q, the same Q as on holohub.io: ask me what something is, or what you can do here.",
    },
    say={
        (0, 0): "I'm **Q**. I know what's on this page and what's yours on this device.\n\n- **Explain:** ask what anything here is\n- **Make:** ask me to set up a new vault\n- **Run:** ask me to run a model, within the limit you set\n\nAsk in your own words.",
        (2, 1): "Here is a draft of a new vault named **<NAME>**.\n\nIt is private to you and holds no files yet. Nothing is created until you confirm.",
        (2, 2): "Done. Your vault **<NAME>** is created and signed with your Prism ID on this device.\n\nYou can undo it below, or later from your changes.",
        (3, 1): "Running **{0}** once costs **<AMOUNT>**. Confirm and I will approve it.",
        (3, 2): "Approved: one run of **{0}** for **<AMOUNT>**. You have **<AFTER>** left today to spend without being asked.\n\nYour wallet pays the seller now, under its own limits too, and asks you first if the payment is above what you let go without asking.",
        (3, 5): "Running **{0}** costs **<AMOUNT>**, more than the **<LEFT>** you have left today to spend without being asked.\n\nConfirm to approve it once, or raise your limit.",
        (4, 1): "Delete the vault **{0}**?\n\nI keep its earlier version, so you can undo this. Nothing is deleted until you confirm.",
        (4, 2): "Deleted **{0}**. Its earlier version is kept, so you can undo this from your changes.",
        (5, 0): "**Your vaults:** {8}.",
    },
    wrong={3: "Open a model or Compute first, then ask me to run it.", 4: "Open the vault you want to delete first, then ask me again."},
    sign_in="That needs your **Prism ID**. Sign in on this device first: your key never leaves it.",
    invalid="Q could not read that request.",
    draft="Here is a draft. Nothing changes until you confirm.",
    done="Done. It is signed with your Prism ID and listed under your changes.",
    title={0: "Getting started", 1: "Page inquiry", 2: "New vault", 3: "Running a model", 4: "Deleting a vault", 5: "Your vaults"},
    steps={0: "Read this page", 1: "Read this page, drafted a change", 2: "Checked your level, signed with your Prism ID", 3: "Looked for your Prism ID",
           4: "Checked what you let me do", 5: "Checked your limit", 6: "Read this page", 7: "Could not read the request"},
    agent=("I can't do that for an agent. Agents have been let **", "**; this needs **", "**.\n\nOnly the person can change what agents may do, signed with their Prism ID."),
    you=("I can't do that yet. You have let me **", "**; this needs **", "**.\n\nYou can change that from the level under the message box, signed with your Prism ID."),
)

T["es"] = dict(
    lp=["nada en tu nombre todavía", "solo leer y explicar", "preparar cambios que tú confirmas", "actuar por su cuenta dentro de tus límites"],
    lpy=["nada en tu nombre todavía", "solo leer y explicar", "preparar cambios que tú confirmas", "actuar por mi cuenta dentro de tus límites"],
    need={2: "preparar cambios", 3: "preparar cambios", 4: "actuar por su cuenta", 5: "leer tus propias cosas", "more": "más"},
    explain={
        0: "**HoloHub** es donde encuentras, usas y compartes modelos de IA abiertos, almacenamiento y cómputo.\n\n- **Modelos:** modelos abiertos, cada uno verificado en este dispositivo al descargarlo\n- **Almacenamiento:** bóvedas que guardan tus archivos con el proveedor que elijas\n- **Cómputo:** ejecuta un modelo y paga por uso, dentro del límite que fijes\n\nAbre cualquiera y pregúntame por él.",
        1: "Esta es la lista de **modelos abiertos**. Cada fila es un modelo: su nombre, quién lo hizo, qué hace y cuántas veces se descarga.\n\nEscribe en el buscador para acotarla, o abre un modelo y pídeme que te lo explique.",
        2: "**{0}** es un modelo de {1} para {2}.\n\n- **Tamaño:** {4}\n- **Licencia:** {3}\n- **Descargas:** {5}\n\nCada archivo que descargues se verifica en este dispositivo con su huella antes de usarlo. Pídeme que lo ejecute y lo haré, dentro del límite que fijes.",
        3: "Esto es **Almacenamiento**: bóvedas que guardan tus archivos con el proveedor que elijas.\n\nCada archivo se verifica en este dispositivo al leerlo. Pídeme que te cree una bóveda nueva.",
        4: "**{0}** es una bóveda de {1}.\n\nContiene {4}. Cada archivo se verifica en este dispositivo al leerlo.",
        5: "Esto es **Cómputo**: ejecuta un modelo en la máquina que elijas y paga por uso, dentro del límite que fijes.\n\nAbre un modelo y pídeme que lo ejecute.",
        6: "**HoloHub** es donde encuentras, usas y compartes modelos de IA abiertos, almacenamiento y cómputo. Pregúntame por cualquier página.",
        7: "Estás en **Hologram**, tu propio ordenador en este navegador. Soy Q, el mismo Q que en holohub.io: pregúntame qué es algo o qué puedes hacer aquí.",
    },
    say={
        (0, 0): "Soy **Q**. Sé lo que hay en esta página y lo que es tuyo en este dispositivo.\n\n- **Explicar:** pregunta qué es cualquier cosa de aquí\n- **Crear:** pídeme una bóveda nueva\n- **Ejecutar:** pídeme que ejecute un modelo, dentro del límite que fijes\n\nPregunta con tus propias palabras.",
        (2, 1): "Este es el borrador de una bóveda nueva llamada **<NAME>**.\n\nEs privada y todavía no tiene archivos. No se crea nada hasta que confirmes.",
        (2, 2): "Hecho. Tu bóveda **<NAME>** está creada y firmada con tu Prism ID en este dispositivo.\n\nPuedes deshacerlo abajo, o más tarde desde tus cambios.",
        (3, 1): "Ejecutar **{0}** una vez cuesta **<AMOUNT>**. Confirma y lo aprobaré.",
        (3, 2): "Aprobado: una ejecución de **{0}** por **<AMOUNT>**. Te quedan **<AFTER>** hoy para gastar sin que te pregunte.\n\nTu billetera paga ahora al vendedor, también bajo sus propios límites, y te pregunta antes si el pago supera lo que dejas pasar sin preguntar.",
        (3, 5): "Ejecutar **{0}** cuesta **<AMOUNT>**, más de los **<LEFT>** que te quedan hoy para gastar sin que te pregunte.\n\nConfirma para aprobarlo una vez, o sube tu límite.",
        (4, 1): "¿Borrar la bóveda **{0}**?\n\nGuardo su versión anterior, así que puedes deshacerlo. No se borra nada hasta que confirmes.",
        (4, 2): "**{0}** borrada. Su versión anterior se guarda, así que puedes deshacerlo desde tus cambios.",
        (5, 0): "**Tus bóvedas:** {8}.",
    },
    wrong={3: "Abre primero un modelo o Cómputo y luego pídeme que lo ejecute.", 4: "Abre primero la bóveda que quieres borrar y vuelve a pedírmelo."},
    sign_in="Para eso necesitas tu **Prism ID**. Inicia sesión primero en este dispositivo: tu clave nunca sale de él.",
    invalid="Q no pudo leer esa petición.",
    draft="Aquí tienes un borrador. Nada cambia hasta que confirmes.",
    done="Hecho. Está firmado con tu Prism ID y aparece en tus cambios.",
    title={0: "Primeros pasos", 1: "Sobre esta página", 2: "Bóveda nueva", 3: "Ejecutar un modelo", 4: "Borrar una bóveda", 5: "Tus bóvedas"},
    steps={0: "Leí esta página", 1: "Leí esta página, preparé un cambio", 2: "Comprobé tu nivel, firmado con tu Prism ID", 3: "Busqué tu Prism ID",
           4: "Comprobé lo que me permites", 5: "Comprobé tu límite", 6: "Leí esta página", 7: "No pude leer la petición"},
    agent=("No puedo hacer eso para un agente. Los agentes pueden: **", "**. Esto requiere: **", "**.\n\nSolo la persona puede cambiar lo que pueden hacer los agentes, firmado con su Prism ID."),
    you=("Todavía no puedo hacer eso. Me permites: **", "**. Esto requiere: **", "**.\n\nPuedes cambiarlo desde el nivel bajo el cuadro de mensaje, firmado con tu Prism ID."),
)

T["fr"] = dict(
    lp=["rien en votre nom pour l'instant", "lire et expliquer seulement", "préparer des changements que vous confirmez", "agir seuls dans les limites fixées"],
    lpy=["rien en votre nom pour l'instant", "lire et expliquer seulement", "préparer des changements que vous confirmez", "agir seul dans vos limites"],
    need={2: "préparer des changements", 3: "préparer des changements", 4: "agir seul", 5: "lire vos propres données", "more": "plus"},
    explain={
        0: "**HoloHub** est l'endroit où trouver, utiliser et partager des modèles d'IA ouverts, du stockage et du calcul.\n\n- **Modèles :** des modèles ouverts, chacun vérifié sur cet appareil quand vous le récupérez\n- **Stockage :** des coffres qui gardent vos fichiers chez le fournisseur de votre choix\n- **Calcul :** lancez un modèle et payez à l'usage, dans la limite que vous fixez\n\nOuvrez-en un et posez-moi la question.",
        1: "Voici la liste des **modèles ouverts**. Chaque ligne est un modèle : son nom, son auteur, ce qu'il fait et combien de fois il est téléchargé.\n\nTapez dans la recherche pour la réduire, ou ouvrez un modèle et demandez-moi de l'expliquer.",
        2: "**{0}** est un modèle de {1} pour {2}.\n\n- **Taille :** {4}\n- **Licence :** {3}\n- **Téléchargements :** {5}\n\nChaque fichier que vous récupérez est vérifié sur cet appareil avec son empreinte avant d'être utilisé. Demandez-moi de le lancer, et je le ferai, dans la limite que vous fixez.",
        3: "Voici le **Stockage** : des coffres qui gardent vos fichiers chez le fournisseur de votre choix.\n\nChaque fichier est vérifié sur cet appareil à la relecture. Demandez-moi de vous créer un coffre.",
        4: "**{0}** est un coffre appartenant à {1}.\n\nIl contient {4}. Chaque fichier est vérifié sur cet appareil à la lecture.",
        5: "Voici le **Calcul** : lancez un modèle sur la machine de votre choix et payez à l'usage, dans la limite que vous fixez.\n\nOuvrez un modèle et demandez-moi de le lancer.",
        6: "**HoloHub** est l'endroit où trouver, utiliser et partager des modèles d'IA ouverts, du stockage et du calcul. Posez-moi une question sur n'importe quelle page.",
        7: "Vous êtes sur **Hologram**, votre propre ordinateur dans ce navigateur. Je suis Q, le même Q que sur holohub.io : demandez-moi ce qu'est quelque chose, ou ce que vous pouvez faire ici.",
    },
    say={
        (0, 0): "Je suis **Q**. Je sais ce qu'il y a sur cette page et ce qui est à vous sur cet appareil.\n\n- **Expliquer :** demandez ce qu'est n'importe quoi ici\n- **Créer :** demandez-moi un nouveau coffre\n- **Lancer :** demandez-moi de lancer un modèle, dans la limite que vous fixez\n\nDemandez avec vos propres mots.",
        (2, 1): "Voici le brouillon d'un nouveau coffre nommé **<NAME>**.\n\nIl est privé et ne contient encore aucun fichier. Rien n'est créé avant votre confirmation.",
        (2, 2): "C'est fait. Votre coffre **<NAME>** est créé et signé avec votre Prism ID sur cet appareil.\n\nVous pouvez l'annuler ci-dessous, ou plus tard depuis vos changements.",
        (3, 1): "Lancer **{0}** une fois coûte **<AMOUNT>**. Confirmez et je l'approuverai.",
        (3, 2): "Approuvé : un lancement de **{0}** pour **<AMOUNT>**. Il vous reste **<AFTER>** aujourd'hui à dépenser sans qu'on vous demande.\n\nVotre portefeuille paie maintenant le vendeur, sous ses propres limites aussi, et vous demande d'abord si le paiement dépasse ce que vous laissez passer sans demander.",
        (3, 5): "Lancer **{0}** coûte **<AMOUNT>**, plus que les **<LEFT>** qu'il vous reste aujourd'hui à dépenser sans qu'on vous demande.\n\nConfirmez pour l'approuver une fois, ou augmentez votre limite.",
        (4, 1): "Supprimer le coffre **{0}** ?\n\nJe garde sa version précédente, vous pourrez donc annuler. Rien n'est supprimé avant votre confirmation.",
        (4, 2): "**{0}** supprimé. Sa version précédente est conservée, vous pouvez annuler depuis vos changements.",
        (5, 0): "**Vos coffres :** {8}.",
    },
    wrong={3: "Ouvrez d'abord un modèle ou le Calcul, puis demandez-moi de le lancer.", 4: "Ouvrez d'abord le coffre à supprimer, puis redemandez-moi."},
    sign_in="Il faut votre **Prism ID**. Connectez-vous d'abord sur cet appareil : votre clé ne le quitte jamais.",
    invalid="Q n'a pas pu lire cette demande.",
    draft="Voici un brouillon. Rien ne change avant votre confirmation.",
    done="C'est fait. C'est signé avec votre Prism ID et listé dans vos changements.",
    title={0: "Pour commencer", 1: "Question sur la page", 2: "Nouveau coffre", 3: "Lancer un modèle", 4: "Supprimer un coffre", 5: "Vos coffres"},
    steps={0: "Lu cette page", 1: "Lu cette page, préparé un changement", 2: "Vérifié votre niveau, signé avec votre Prism ID", 3: "Cherché votre Prism ID",
           4: "Vérifié ce que vous m'autorisez", 5: "Vérifié votre limite", 6: "Lu cette page", 7: "Demande illisible"},
    agent=("Je ne peux pas faire cela pour un agent. Les agents peuvent : **", "**. Il faut : **", "**.\n\nSeule la personne peut changer ce que les agents peuvent faire, signé avec son Prism ID."),
    you=("Je ne peux pas encore faire cela. Vous m'autorisez à : **", "**. Il faut : **", "**.\n\nVous pouvez le changer depuis le niveau sous la zone de message, signé avec votre Prism ID."),
)

T["de"] = dict(
    lp=["noch nichts in deinem Namen", "nur lesen und erklären", "Änderungen entwerfen, die du bestätigst", "selbst handeln innerhalb deiner Grenzen"],
    lpy=["noch nichts in deinem Namen", "nur lesen und erklären", "Änderungen entwerfen, die du bestätigst", "selbst handeln innerhalb deiner Grenzen"],
    need={2: "Änderungen entwerfen", 3: "Änderungen entwerfen", 4: "selbst handeln", 5: "deine eigenen Dinge lesen", "more": "mehr"},
    explain={
        0: "**HoloHub** ist der Ort, an dem du offene KI-Modelle, Speicher und Rechenleistung findest, nutzt und teilst.\n\n- **Modelle:** offene Modelle, jedes beim Laden auf diesem Gerät geprüft\n- **Speicher:** Tresore, die deine Dateien bei einem Anbieter deiner Wahl halten\n- **Rechenleistung:** ein Modell ausführen und pro Nutzung zahlen, innerhalb deines Limits\n\nÖffne eines davon und frag mich danach.",
        1: "Das ist die Liste der **offenen Modelle**. Jede Zeile ist ein Modell: Name, Hersteller, was es tut und wie oft es geladen wird.\n\nTippe ins Suchfeld, um sie einzugrenzen, oder öffne ein Modell und bitte mich, es zu erklären.",
        2: "**{0}** ist ein Modell von {1} für {2}.\n\n- **Größe:** {4}\n- **Lizenz:** {3}\n- **Downloads:** {5}\n\nJede Datei, die du lädst, wird auf diesem Gerät mit ihrem Fingerabdruck geprüft, bevor sie benutzt wird. Bitte mich, es auszuführen, und ich tue es, innerhalb deines Limits.",
        3: "Das ist **Speicher**: Tresore, die deine Dateien bei einem Anbieter deiner Wahl halten.\n\nJede Datei wird beim Zurücklesen auf diesem Gerät geprüft. Bitte mich, dir einen neuen Tresor anzulegen.",
        4: "**{0}** ist ein Tresor von {1}.\n\nEr enthält {4}. Jede Datei darin wird beim Lesen auf diesem Gerät geprüft.",
        5: "Das ist **Rechenleistung**: ein Modell auf einer Maschine deiner Wahl ausführen und pro Nutzung zahlen, innerhalb deines Limits.\n\nÖffne ein Modell und bitte mich, es auszuführen.",
        6: "**HoloHub** ist der Ort, an dem du offene KI-Modelle, Speicher und Rechenleistung findest, nutzt und teilst. Frag mich zu jeder Seite.",
        7: "Du bist in **Hologram**, deinem eigenen Computer in diesem Browser. Ich bin Q, derselbe Q wie auf holohub.io: Frag mich, was etwas ist oder was du hier tun kannst.",
    },
    say={
        (0, 0): "Ich bin **Q**. Ich weiß, was auf dieser Seite steht und was dir auf diesem Gerät gehört.\n\n- **Erklären:** frag, was hier etwas ist\n- **Anlegen:** bitte mich um einen neuen Tresor\n- **Ausführen:** bitte mich, ein Modell auszuführen, innerhalb deines Limits\n\nFrag in deinen eigenen Worten.",
        (2, 1): "Hier ist der Entwurf eines neuen Tresors namens **<NAME>**.\n\nEr ist privat und enthält noch keine Dateien. Nichts wird angelegt, bis du bestätigst.",
        (2, 2): "Erledigt. Dein Tresor **<NAME>** ist angelegt und mit deiner Prism ID auf diesem Gerät signiert.\n\nDu kannst es unten rückgängig machen oder später in deinen Änderungen.",
        (3, 1): "**{0}** einmal auszuführen kostet **<AMOUNT>**. Bestätige, und ich gebe es frei.",
        (3, 2): "Freigegeben: eine Ausführung von **{0}** für **<AMOUNT>**. Du hast heute noch **<AFTER>**, die ich ohne Nachfrage ausgeben darf.\n\nDeine Wallet bezahlt jetzt den Anbieter, auch unter ihren eigenen Grenzen, und fragt dich vorher, wenn die Zahlung über dem liegt, was du ohne Nachfrage erlaubst.",
        (3, 5): "**{0}** auszuführen kostet **<AMOUNT>**, mehr als die **<LEFT>**, die du heute noch ohne Nachfrage ausgeben lässt.\n\nBestätige, um es einmal freizugeben, oder erhöhe dein Limit.",
        (4, 1): "Den Tresor **{0}** löschen?\n\nIch behalte seine frühere Version, du kannst es also rückgängig machen. Nichts wird gelöscht, bis du bestätigst.",
        (4, 2): "**{0}** gelöscht. Die frühere Version bleibt erhalten, du kannst es in deinen Änderungen rückgängig machen.",
        (5, 0): "**Deine Tresore:** {8}.",
    },
    wrong={3: "Öffne zuerst ein Modell oder Rechenleistung und bitte mich dann, es auszuführen.", 4: "Öffne zuerst den Tresor, den du löschen willst, und frag mich dann noch einmal."},
    sign_in="Dafür brauchst du deine **Prism ID**. Melde dich zuerst auf diesem Gerät an: dein Schlüssel verlässt es nie.",
    invalid="Q konnte diese Anfrage nicht lesen.",
    draft="Hier ist ein Entwurf. Nichts ändert sich, bis du bestätigst.",
    done="Erledigt. Es ist mit deiner Prism ID signiert und steht in deinen Änderungen.",
    title={0: "Erste Schritte", 1: "Frage zur Seite", 2: "Neuer Tresor", 3: "Ein Modell ausführen", 4: "Einen Tresor löschen", 5: "Deine Tresore"},
    steps={0: "Diese Seite gelesen", 1: "Diese Seite gelesen, eine Änderung entworfen", 2: "Deine Stufe geprüft, mit deiner Prism ID signiert", 3: "Nach deiner Prism ID gesucht",
           4: "Geprüft, was du mir erlaubst", 5: "Dein Limit geprüft", 6: "Diese Seite gelesen", 7: "Anfrage nicht lesbar"},
    agent=("Das kann ich für einen Agenten nicht tun. Agenten dürfen: **", "**. Nötig ist: **", "**.\n\nNur die Person kann ändern, was Agenten dürfen, signiert mit ihrer Prism ID."),
    you=("Das kann ich noch nicht tun. Du erlaubst mir: **", "**. Nötig ist: **", "**.\n\nDu kannst das über die Stufe unter dem Eingabefeld ändern, signiert mit deiner Prism ID."),
)

T["pt"] = dict(
    lp=["nada em seu nome ainda", "apenas ler e explicar", "preparar mudanças que você confirma", "agir por conta própria dentro dos seus limites"],
    lpy=["nada em seu nome ainda", "apenas ler e explicar", "preparar mudanças que você confirma", "agir por conta própria dentro dos seus limites"],
    need={2: "preparar mudanças", 3: "preparar mudanças", 4: "agir por conta própria", 5: "ler as suas coisas", "more": "mais"},
    explain={
        0: "**HoloHub** é onde você encontra, usa e compartilha modelos de IA abertos, armazenamento e computação.\n\n- **Modelos:** modelos abertos, cada um verificado neste dispositivo ao ser baixado\n- **Armazenamento:** cofres que guardam seus arquivos com o provedor que você escolher\n- **Computação:** execute um modelo e pague por uso, dentro do limite que você definir\n\nAbra qualquer um e me pergunte sobre ele.",
        1: "Esta é a lista de **modelos abertos**. Cada linha é um modelo: nome, quem o fez, o que faz e quantas vezes é baixado.\n\nDigite na busca para filtrar, ou abra um modelo e peça que eu o explique.",
        2: "**{0}** é um modelo de {1} para {2}.\n\n- **Tamanho:** {4}\n- **Licença:** {3}\n- **Downloads:** {5}\n\nCada arquivo que você baixa é verificado neste dispositivo com a sua impressão digital antes de ser usado. Peça que eu o execute, e eu executo, dentro do limite que você definir.",
        3: "Isto é **Armazenamento**: cofres que guardam seus arquivos com o provedor que você escolher.\n\nCada arquivo é verificado neste dispositivo ao ser lido. Peça que eu crie um cofre novo.",
        4: "**{0}** é um cofre de {1}.\n\nEle guarda {4}. Cada arquivo é verificado neste dispositivo ao ser lido.",
        5: "Isto é **Computação**: execute um modelo numa máquina que você escolher e pague por uso, dentro do limite que você definir.\n\nAbra um modelo e peça que eu o execute.",
        6: "**HoloHub** é onde você encontra, usa e compartilha modelos de IA abertos, armazenamento e computação. Pergunte-me sobre qualquer página.",
        7: "Você está no **Hologram**, o seu próprio computador neste navegador. Sou o Q, o mesmo Q do holohub.io: pergunte-me o que é algo ou o que pode fazer aqui.",
    },
    say={
        (0, 0): "Eu sou o **Q**. Sei o que há nesta página e o que é seu neste dispositivo.\n\n- **Explicar:** pergunte o que é qualquer coisa aqui\n- **Criar:** peça um cofre novo\n- **Executar:** peça que eu execute um modelo, dentro do limite que você definir\n\nPergunte com as suas palavras.",
        (2, 1): "Aqui está o rascunho de um cofre novo chamado **<NAME>**.\n\nEle é privado e ainda não tem arquivos. Nada é criado até você confirmar.",
        (2, 2): "Feito. O seu cofre **<NAME>** foi criado e assinado com o seu Prism ID neste dispositivo.\n\nVocê pode desfazer abaixo, ou depois nas suas mudanças.",
        (3, 1): "Executar **{0}** uma vez custa **<AMOUNT>**. Confirme e eu aprovo.",
        (3, 2): "Aprovado: uma execução de **{0}** por **<AMOUNT>**. Você ainda tem **<AFTER>** hoje para gastar sem que eu pergunte.\n\nA sua carteira paga agora ao vendedor, também dentro dos próprios limites, e pergunta antes se o pagamento passar do que você deixa sem perguntar.",
        (3, 5): "Executar **{0}** custa **<AMOUNT>**, mais do que os **<LEFT>** que você ainda tem hoje para gastar sem que eu pergunte.\n\nConfirme para aprovar uma vez, ou aumente o seu limite.",
        (4, 1): "Excluir o cofre **{0}**?\n\nGuardo a versão anterior, então você pode desfazer. Nada é excluído até você confirmar.",
        (4, 2): "**{0}** excluído. A versão anterior fica guardada, então você pode desfazer nas suas mudanças.",
        (5, 0): "**Os seus cofres:** {8}.",
    },
    wrong={3: "Abra primeiro um modelo ou a Computação, depois peça que eu o execute.", 4: "Abra primeiro o cofre que quer excluir, depois peça de novo."},
    sign_in="Isso precisa do seu **Prism ID**. Entre primeiro neste dispositivo: a sua chave nunca sai dele.",
    invalid="O Q não conseguiu ler esse pedido.",
    draft="Aqui está um rascunho. Nada muda até você confirmar.",
    done="Feito. Está assinado com o seu Prism ID e aparece nas suas mudanças.",
    title={0: "Primeiros passos", 1: "Sobre esta página", 2: "Cofre novo", 3: "Executar um modelo", 4: "Excluir um cofre", 5: "Os seus cofres"},
    steps={0: "Li esta página", 1: "Li esta página, preparei uma mudança", 2: "Verifiquei o seu nível, assinado com o seu Prism ID", 3: "Procurei o seu Prism ID",
           4: "Verifiquei o que você me permite", 5: "Verifiquei o seu limite", 6: "Li esta página", 7: "Não consegui ler o pedido"},
    agent=("Não posso fazer isso para um agente. Os agentes podem: **", "**. Isto exige: **", "**.\n\nSó a pessoa pode mudar o que os agentes podem fazer, assinado com o Prism ID dela."),
    you=("Ainda não posso fazer isso. Você me permite: **", "**. Isto exige: **", "**.\n\nVocê pode mudar isso no nível abaixo da caixa de mensagem, assinado com o seu Prism ID."),
)

T["it"] = dict(
    lp=["ancora niente a tuo nome", "solo leggere e spiegare", "preparare modifiche che confermi tu", "agire da soli entro i tuoi limiti"],
    lpy=["ancora niente a tuo nome", "solo leggere e spiegare", "preparare modifiche che confermi tu", "agire da solo entro i tuoi limiti"],
    need={2: "preparare modifiche", 3: "preparare modifiche", 4: "agire da solo", 5: "leggere le tue cose", "more": "di più"},
    explain={
        0: "**HoloHub** è dove trovi, usi e condividi modelli di IA aperti, spazio di archiviazione e calcolo.\n\n- **Modelli:** modelli aperti, ognuno verificato su questo dispositivo quando lo scarichi\n- **Archiviazione:** caveau che custodiscono i tuoi file presso il fornitore che scegli\n- **Calcolo:** esegui un modello e paghi a consumo, entro il limite che imposti\n\nAprine uno e chiedimi qualcosa.",
        1: "Questo è l'elenco dei **modelli aperti**. Ogni riga è un modello: il nome, chi l'ha fatto, cosa fa e quanto spesso viene scaricato.\n\nScrivi nella ricerca per restringerlo, oppure apri un modello e chiedimi di spiegarlo.",
        2: "**{0}** è un modello di {1} per {2}.\n\n- **Dimensione:** {4}\n- **Licenza:** {3}\n- **Download:** {5}\n\nOgni file che scarichi viene verificato su questo dispositivo con la sua impronta prima dell'uso. Chiedimi di eseguirlo e lo farò, entro il limite che imposti.",
        3: "Questa è l'**Archiviazione**: caveau che custodiscono i tuoi file presso il fornitore che scegli.\n\nOgni file viene verificato su questo dispositivo quando viene riletto. Chiedimi di crearti un nuovo caveau.",
        4: "**{0}** è un caveau di {1}.\n\nContiene {4}. Ogni file viene verificato su questo dispositivo quando viene letto.",
        5: "Questo è il **Calcolo**: esegui un modello su una macchina che scegli e paghi a consumo, entro il limite che imposti.\n\nApri un modello e chiedimi di eseguirlo.",
        6: "**HoloHub** è dove trovi, usi e condividi modelli di IA aperti, spazio di archiviazione e calcolo. Chiedimi di qualsiasi pagina.",
        7: "Sei su **Hologram**, il tuo computer in questo browser. Sono Q, lo stesso Q di holohub.io: chiedimi cos'è qualcosa o cosa puoi fare qui.",
    },
    say={
        (0, 0): "Sono **Q**. So cosa c'è in questa pagina e cosa è tuo su questo dispositivo.\n\n- **Spiegare:** chiedi cos'è qualsiasi cosa qui\n- **Creare:** chiedimi un nuovo caveau\n- **Eseguire:** chiedimi di eseguire un modello, entro il limite che imposti\n\nChiedi con parole tue.",
        (2, 1): "Ecco la bozza di un nuovo caveau chiamato **<NAME>**.\n\nÈ privato e non contiene ancora file. Non viene creato nulla finché non confermi.",
        (2, 2): "Fatto. Il tuo caveau **<NAME>** è creato e firmato con il tuo Prism ID su questo dispositivo.\n\nPuoi annullarlo qui sotto, o più tardi dalle tue modifiche.",
        (3, 1): "Eseguire **{0}** una volta costa **<AMOUNT>**. Conferma e lo approverò.",
        (3, 2): "Approvato: un'esecuzione di **{0}** per **<AMOUNT>**. Oggi ti restano **<AFTER>** da spendere senza che ti chieda.\n\nIl tuo portafoglio paga ora il venditore, anche entro i propri limiti, e ti chiede prima se il pagamento supera ciò che lasci passare senza chiedere.",
        (3, 5): "Eseguire **{0}** costa **<AMOUNT>**, più dei **<LEFT>** che oggi ti restano da spendere senza che ti chieda.\n\nConferma per approvarlo una volta, o alza il tuo limite.",
        (4, 1): "Eliminare il caveau **{0}**?\n\nTengo la sua versione precedente, quindi puoi annullare. Non viene eliminato nulla finché non confermi.",
        (4, 2): "**{0}** eliminato. La versione precedente è conservata, quindi puoi annullare dalle tue modifiche.",
        (5, 0): "**I tuoi caveau:** {8}.",
    },
    wrong={3: "Apri prima un modello o il Calcolo, poi chiedimi di eseguirlo.", 4: "Apri prima il caveau da eliminare, poi chiedimelo di nuovo."},
    sign_in="Serve il tuo **Prism ID**. Accedi prima su questo dispositivo: la tua chiave non lo lascia mai.",
    invalid="Q non è riuscito a leggere questa richiesta.",
    draft="Ecco una bozza. Non cambia nulla finché non confermi.",
    done="Fatto. È firmato con il tuo Prism ID ed è nelle tue modifiche.",
    title={0: "Per iniziare", 1: "Domanda sulla pagina", 2: "Nuovo caveau", 3: "Eseguire un modello", 4: "Eliminare un caveau", 5: "I tuoi caveau"},
    steps={0: "Letto questa pagina", 1: "Letto questa pagina, preparato una modifica", 2: "Controllato il tuo livello, firmato con il tuo Prism ID", 3: "Cercato il tuo Prism ID",
           4: "Controllato cosa mi permetti", 5: "Controllato il tuo limite", 6: "Letto questa pagina", 7: "Richiesta illeggibile"},
    agent=("Non posso farlo per un agente. Gli agenti possono: **", "**. Serve: **", "**.\n\nSolo la persona può cambiare cosa possono fare gli agenti, firmato con il suo Prism ID."),
    you=("Non posso ancora farlo. Mi permetti di: **", "**. Serve: **", "**.\n\nPuoi cambiarlo dal livello sotto la casella del messaggio, firmato con il tuo Prism ID."),
)

T["ru"] = dict(
    lp=["пока ничего от вашего имени", "только читать и объяснять", "готовить изменения, которые вы подтверждаете", "действовать сами в ваших пределах"],
    lpy=["пока ничего от вашего имени", "только читать и объяснять", "готовить изменения, которые вы подтверждаете", "действовать самостоятельно в ваших пределах"],
    need={2: "готовить изменения", 3: "готовить изменения", 4: "действовать самостоятельно", 5: "читать ваши данные", "more": "больше"},
    explain={
        0: "**HoloHub** — место, где можно найти, использовать и делиться открытыми моделями ИИ, хранилищем и вычислениями.\n\n- **Модели:** открытые модели, каждая проверяется на этом устройстве при загрузке\n- **Хранилище:** хранилища ваших файлов у любого выбранного вами провайдера\n- **Вычисления:** запускайте модель и платите за использование в пределах вашего лимита\n\nОткройте любой раздел и спросите меня о нём.",
        1: "Это список **открытых моделей**. Каждая строка — одна модель: название, автор, что она делает и как часто её скачивают.\n\nНачните вводить в поиске, чтобы сузить список, или откройте модель и попросите меня объяснить её.",
        2: "**{0}** — модель от {1} для задачи «{2}».\n\n- **Размер:** {4}\n- **Лицензия:** {3}\n- **Загрузки:** {5}\n\nКаждый файл, который вы загружаете, проверяется на этом устройстве по отпечатку перед использованием. Попросите меня запустить её, и я запущу в пределах вашего лимита.",
        3: "Это **Хранилище**: хранилища ваших файлов у любого выбранного вами провайдера.\n\nКаждый файл проверяется на этом устройстве при чтении. Попросите меня создать новое хранилище.",
        4: "**{0}** — хранилище, принадлежащее {1}.\n\nВ нём {4}. Каждый файл проверяется на этом устройстве при чтении.",
        5: "Это **Вычисления**: запускайте модель на выбранной машине и платите за использование в пределах вашего лимита.\n\nОткройте модель и попросите меня запустить её.",
        6: "**HoloHub** — место, где можно найти, использовать и делиться открытыми моделями ИИ, хранилищем и вычислениями. Спросите меня о любой странице.",
        7: "Вы в **Hologram**, своём компьютере в этом браузере. Я Q, тот же Q, что и на holohub.io: спросите, что это такое или что здесь можно сделать.",
    },
    say={
        (0, 0): "Я **Q**. Я знаю, что на этой странице и что принадлежит вам на этом устройстве.\n\n- **Объяснить:** спросите, что здесь что\n- **Создать:** попросите новое хранилище\n- **Запустить:** попросите запустить модель в пределах вашего лимита\n\nСпрашивайте своими словами.",
        (2, 1): "Вот черновик нового хранилища **<NAME>**.\n\nОно личное и пока без файлов. Ничего не создаётся, пока вы не подтвердите.",
        (2, 2): "Готово. Ваше хранилище **<NAME>** создано и подписано вашим Prism ID на этом устройстве.\n\nЭто можно отменить ниже или позже в ваших изменениях.",
        (3, 1): "Один запуск **{0}** стоит **<AMOUNT>**. Подтвердите, и я одобрю его.",
        (3, 2): "Одобрено: один запуск **{0}** за **<AMOUNT>**. Сегодня у вас осталось **<AFTER>**, которые можно тратить без вопроса.\n\nВаш кошелёк сейчас платит продавцу, тоже в своих пределах, и сначала спросит вас, если платёж больше того, что вы разрешили без вопроса.",
        (3, 5): "Запуск **{0}** стоит **<AMOUNT>**, больше, чем **<LEFT>**, которые у вас остались сегодня для трат без вопроса.\n\nПодтвердите, чтобы одобрить один раз, или повысьте лимит.",
        (4, 1): "Удалить хранилище **{0}**?\n\nЯ сохраню его прежнюю версию, так что это можно отменить. Ничего не удаляется, пока вы не подтвердите.",
        (4, 2): "**{0}** удалено. Прежняя версия сохранена, так что это можно отменить в ваших изменениях.",
        (5, 0): "**Ваши хранилища:** {8}.",
    },
    wrong={3: "Сначала откройте модель или Вычисления, затем попросите меня её запустить.", 4: "Сначала откройте хранилище, которое хотите удалить, затем попросите снова."},
    sign_in="Для этого нужен ваш **Prism ID**. Сначала войдите на этом устройстве: ваш ключ никогда его не покидает.",
    invalid="Q не смог прочитать этот запрос.",
    draft="Вот черновик. Ничего не изменится, пока вы не подтвердите.",
    done="Готово. Подписано вашим Prism ID и добавлено в ваши изменения.",
    title={0: "Начало", 1: "Вопрос о странице", 2: "Новое хранилище", 3: "Запуск модели", 4: "Удаление хранилища", 5: "Ваши хранилища"},
    steps={0: "Прочитал эту страницу", 1: "Прочитал страницу, подготовил изменение", 2: "Проверил ваш уровень, подписано Prism ID", 3: "Искал ваш Prism ID",
           4: "Проверил, что вы мне разрешаете", 5: "Проверил ваш лимит", 6: "Прочитал эту страницу", 7: "Не смог прочитать запрос"},
    agent=("Я не могу сделать это для агента. Агентам разрешено: **", "**. Для этого нужно: **", "**.\n\nТолько человек может изменить, что разрешено агентам, подписав это своим Prism ID."),
    you=("Пока я не могу этого сделать. Вы разрешаете мне: **", "**. Для этого нужно: **", "**.\n\nЭто можно изменить в уровне под полем сообщения, подписав вашим Prism ID."),
)

T["zh"] = dict(
    lp=["尚未代表你做任何事", "只读取和解释", "起草由你确认的更改", "在你设定的限额内自行操作"],
    lpy=["尚未代表你做任何事", "只读取和解释", "起草由你确认的更改", "在你设定的限额内自行操作"],
    need={2: "起草更改", 3: "起草更改", 4: "自行操作", 5: "读取你自己的内容", "more": "更多权限"},
    explain={
        0: "**HoloHub** 是查找、使用和分享开放 AI 模型、存储和算力的地方。\n\n- **模型：** 开放模型，每个在你获取时都会在本设备上校验\n- **存储：** 用你选择的服务商保存文件的保险库\n- **算力：** 运行模型并按用量付费，不超过你设定的限额\n\n打开任意一项，然后问我。",
        1: "这是**开放模型**列表。每一行是一个模型：名称、作者、用途和下载次数。\n\n在搜索框中输入以缩小范围，或打开一个模型让我解释。",
        2: "**{0}** 是 {1} 发布的模型，用于{2}。\n\n- **大小：** {4}\n- **许可证：** {3}\n- **下载量：** {5}\n\n你获取的每个文件在使用前都会在本设备上按指纹校验。让我运行它，我会在你设定的限额内运行。",
        3: "这里是**存储**：用你选择的服务商保存文件的保险库。\n\n每个文件读回时都会在本设备上校验。让我为你新建一个保险库。",
        4: "**{0}** 是 {1} 的保险库。\n\n其中有 {4}。每个文件读取时都会在本设备上校验。",
        5: "这里是**算力**：在你选择的机器上运行模型，按用量付费，不超过你设定的限额。\n\n打开一个模型，然后让我运行它。",
        6: "**HoloHub** 是查找、使用和分享开放 AI 模型、存储和算力的地方。任何页面都可以问我。",
        7: "你在 **Hologram**，这个浏览器里属于你自己的电脑。我是 Q，和 holohub.io 上的是同一个 Q：问我某样东西是什么，或你在这里能做什么。",
    },
    say={
        (0, 0): "我是 **Q**。我知道这个页面上有什么，以及本设备上哪些是你的。\n\n- **解释：** 问我这里的任何东西是什么\n- **新建：** 让我新建一个保险库\n- **运行：** 让我运行一个模型，不超过你设定的限额\n\n用你自己的话问就好。",
        (2, 1): "这是新保险库 **<NAME>** 的草稿。\n\n它是私有的，还没有文件。在你确认之前不会创建任何东西。",
        (2, 2): "完成。你的保险库 **<NAME>** 已创建，并在本设备上用你的 Prism ID 签名。\n\n你可以在下方撤销，或稍后在你的更改中撤销。",
        (3, 1): "运行一次 **{0}** 需要 **<AMOUNT>**。确认后我会批准。",
        (3, 2): "已批准：运行一次 **{0}**，费用 **<AMOUNT>**。你今天还剩 **<AFTER>** 可以不经询问就花费。\n\n你的钱包现在向卖方付款，也受它自己的限额约束；如果金额超过你允许不经询问的数额，会先问你。",
        (3, 5): "运行 **{0}** 需要 **<AMOUNT>**，超过了你今天还剩的 **<LEFT>** 免询问额度。\n\n确认即可批准这一次，或提高你的限额。",
        (4, 1): "删除保险库 **{0}**？\n\n我会保留它之前的版本，所以可以撤销。在你确认之前不会删除任何东西。",
        (4, 2): "已删除 **{0}**。之前的版本已保留，你可以在你的更改中撤销。",
        (5, 0): "**你的保险库：** {8}。",
    },
    wrong={3: "请先打开一个模型或算力页面，再让我运行。", 4: "请先打开要删除的保险库，再问我一次。"},
    sign_in="这需要你的 **Prism ID**。请先在本设备上登录：你的密钥永远不会离开它。",
    invalid="Q 无法读取这个请求。",
    draft="这是草稿。在你确认之前什么都不会改变。",
    done="完成。已用你的 Prism ID 签名，并列在你的更改中。",
    title={0: "开始使用", 1: "关于本页", 2: "新建保险库", 3: "运行模型", 4: "删除保险库", 5: "你的保险库"},
    steps={0: "读取了本页", 1: "读取了本页，起草了更改", 2: "检查了你的权限，已用 Prism ID 签名", 3: "查找了你的 Prism ID",
           4: "检查了你允许我做的事", 5: "检查了你的限额", 6: "读取了本页", 7: "无法读取请求"},
    agent=("我不能替代理这样做。代理被允许：**", "**。这需要：**", "**。\n\n只有本人才能用自己的 Prism ID 签名，更改代理可以做的事。"),
    you=("我还不能这样做。你允许我：**", "**。这需要：**", "**。\n\n你可以在消息框下方的权限中更改，并用你的 Prism ID 签名。"),
)

T["ja"] = dict(
    lp=["まだ何もしない", "読んで説明するだけ", "あなたが確認する変更を下書きする", "設定した上限内で自分で実行する"],
    lpy=["まだ何もしない", "読んで説明するだけ", "あなたが確認する変更を下書きする", "設定した上限内で自分で実行する"],
    need={2: "変更の下書き", 3: "変更の下書き", 4: "自分で実行すること", 5: "あなたのものを読むこと", "more": "より多くの権限"},
    explain={
        0: "**HoloHub** は、オープンな AI モデル、ストレージ、計算資源を見つけて、使い、共有する場所です。\n\n- **モデル：** オープンなモデル。取得するたびにこのデバイスで検証されます\n- **ストレージ：** 好きなプロバイダーでファイルを保管する保管庫\n- **計算：** モデルを実行し、設定した上限内で使った分だけ支払います\n\nどれかを開いて、私に聞いてください。",
        1: "これは**オープンなモデル**の一覧です。各行が一つのモデルで、名前、作者、用途、ダウンロード数が並んでいます。\n\n検索欄に入力して絞り込むか、モデルを開いて説明を頼んでください。",
        2: "**{0}** は {1} による {2} のモデルです。\n\n- **サイズ：** {4}\n- **ライセンス：** {3}\n- **ダウンロード数：** {5}\n\n取得するファイルはすべて、使う前にこのデバイスで指紋と照合されます。実行を頼まれれば、設定した上限内で実行します。",
        3: "ここは**ストレージ**です。好きなプロバイダーでファイルを保管する保管庫です。\n\nファイルは読み戻すたびにこのデバイスで検証されます。新しい保管庫の作成を頼んでください。",
        4: "**{0}** は {1} の保管庫です。\n\n{4} が入っています。ファイルは読み込むたびにこのデバイスで検証されます。",
        5: "ここは**計算**です。好きなマシンでモデルを実行し、設定した上限内で使った分だけ支払います。\n\nモデルを開いて、実行を頼んでください。",
        6: "**HoloHub** は、オープンな AI モデル、ストレージ、計算資源を見つけて、使い、共有する場所です。どのページについても聞いてください。",
        7: "ここは **Hologram**、このブラウザの中のあなた自身のコンピューターです。私は Q、holohub.io と同じ Q です。何かが何なのか、ここで何ができるのか聞いてください。",
    },
    say={
        (0, 0): "私は **Q** です。このページの内容と、このデバイス上のあなたのものを知っています。\n\n- **説明：** ここにあるものが何か聞いてください\n- **作成：** 新しい保管庫を頼んでください\n- **実行：** 設定した上限内でモデルの実行を頼んでください\n\nご自分の言葉でどうぞ。",
        (2, 1): "新しい保管庫 **<NAME>** の下書きです。\n\n非公開で、まだファイルはありません。確認するまで何も作成されません。",
        (2, 2): "完了しました。保管庫 **<NAME>** を作成し、このデバイスであなたの Prism ID で署名しました。\n\n下から、または後で変更履歴から元に戻せます。",
        (3, 1): "**{0}** を一回実行すると **<AMOUNT>** かかります。確認すれば承認します。",
        (3, 2): "承認しました：**{0}** を一回、**<AMOUNT>** で実行します。今日はあと **<AFTER>** まで確認なしで使えます。\n\nウォレットが今、販売者に支払います。ウォレット自身の上限も守り、確認なしで許可した額を超える支払いは先にあなたに確認します。",
        (3, 5): "**{0}** の実行には **<AMOUNT>** かかり、今日確認なしで使える残り **<LEFT>** を超えます。\n\n一回だけ承認するなら確認を、または上限を上げてください。",
        (4, 1): "保管庫 **{0}** を削除しますか？\n\n以前の版を残すので、元に戻せます。確認するまで何も削除されません。",
        (4, 2): "**{0}** を削除しました。以前の版は残っているので、変更履歴から元に戻せます。",
        (5, 0): "**あなたの保管庫：** {8}。",
    },
    wrong={3: "まずモデルか計算のページを開いてから、実行を頼んでください。", 4: "まず削除したい保管庫を開いてから、もう一度頼んでください。"},
    sign_in="それには **Prism ID** が必要です。まずこのデバイスでサインインしてください。鍵がデバイスの外に出ることはありません。",
    invalid="Q はその依頼を読み取れませんでした。",
    draft="下書きです。確認するまで何も変わりません。",
    done="完了しました。あなたの Prism ID で署名し、変更履歴に載せました。",
    title={0: "はじめに", 1: "このページについて", 2: "新しい保管庫", 3: "モデルの実行", 4: "保管庫の削除", 5: "あなたの保管庫"},
    steps={0: "このページを読みました", 1: "ページを読み、変更を下書きしました", 2: "権限を確認し、Prism ID で署名しました", 3: "Prism ID を探しました",
           4: "許可された範囲を確認しました", 5: "上限を確認しました", 6: "このページを読みました", 7: "依頼を読み取れませんでした"},
    agent=("エージェントのためにそれはできません。エージェントに許可されているのは：**", "**。必要なのは：**", "**。\n\nエージェントにできることを変えられるのは本人だけで、本人の Prism ID で署名します。"),
    you=("まだそれはできません。私に許可されているのは：**", "**。必要なのは：**", "**。\n\nメッセージ欄の下の権限から変更でき、あなたの Prism ID で署名されます。"),
)

T["ko"] = dict(
    lp=["아직 대신 하는 일 없음", "읽고 설명하기만", "당신이 확인하는 변경을 초안으로 작성", "정한 한도 안에서 스스로 실행"],
    lpy=["아직 대신 하는 일 없음", "읽고 설명하기만", "당신이 확인하는 변경을 초안으로 작성", "정한 한도 안에서 스스로 실행"],
    need={2: "변경 초안 작성", 3: "변경 초안 작성", 4: "스스로 실행", 5: "당신의 것을 읽기", "more": "더 많은 권한"},
    explain={
        0: "**HoloHub**는 공개 AI 모델, 저장소, 컴퓨팅을 찾고, 쓰고, 공유하는 곳입니다.\n\n- **모델:** 공개 모델. 가져올 때마다 이 기기에서 검증됩니다\n- **저장소:** 원하는 제공업체에 파일을 보관하는 보관함\n- **컴퓨팅:** 모델을 실행하고, 정한 한도 안에서 쓴 만큼 냅니다\n\n아무거나 열고 저에게 물어보세요.",
        1: "**공개 모델** 목록입니다. 각 행이 하나의 모델로, 이름, 만든 곳, 하는 일, 다운로드 횟수가 나옵니다.\n\n검색창에 입력해 좁히거나, 모델을 열고 설명을 요청하세요.",
        2: "**{0}**은(는) {1}의 {2} 모델입니다.\n\n- **크기:** {4}\n- **라이선스:** {3}\n- **다운로드:** {5}\n\n가져오는 모든 파일은 사용 전에 이 기기에서 지문과 대조됩니다. 실행을 요청하면 정한 한도 안에서 실행합니다.",
        3: "**저장소**입니다. 원하는 제공업체에 파일을 보관하는 보관함입니다.\n\n모든 파일은 다시 읽을 때 이 기기에서 검증됩니다. 새 보관함을 만들어 달라고 해 보세요.",
        4: "**{0}**은(는) {1}의 보관함입니다.\n\n{4}이(가) 들어 있습니다. 모든 파일은 읽을 때 이 기기에서 검증됩니다.",
        5: "**컴퓨팅**입니다. 원하는 머신에서 모델을 실행하고, 정한 한도 안에서 쓴 만큼 냅니다.\n\n모델을 열고 실행을 요청하세요.",
        6: "**HoloHub**는 공개 AI 모델, 저장소, 컴퓨팅을 찾고, 쓰고, 공유하는 곳입니다. 어느 페이지든 물어보세요.",
        7: "여기는 **Hologram**, 이 브라우저 안의 당신만의 컴퓨터입니다. 저는 Q, holohub.io와 같은 Q입니다. 무엇이 무엇인지, 여기서 무엇을 할 수 있는지 물어보세요.",
    },
    say={
        (0, 0): "저는 **Q**입니다. 이 페이지에 무엇이 있는지, 이 기기에서 무엇이 당신 것인지 압니다.\n\n- **설명:** 여기 있는 것이 무엇인지 물어보세요\n- **만들기:** 새 보관함을 요청하세요\n- **실행:** 정한 한도 안에서 모델 실행을 요청하세요\n\n편하게 물어보세요.",
        (2, 1): "새 보관함 **<NAME>**의 초안입니다.\n\n비공개이며 아직 파일이 없습니다. 확인하기 전에는 아무것도 만들어지지 않습니다.",
        (2, 2): "완료했습니다. 보관함 **<NAME>**을(를) 만들고 이 기기에서 Prism ID로 서명했습니다.\n\n아래에서, 또는 나중에 변경 내역에서 되돌릴 수 있습니다.",
        (3, 1): "**{0}**을(를) 한 번 실행하면 **<AMOUNT>**입니다. 확인하면 승인하겠습니다.",
        (3, 2): "승인했습니다: **{0}** 1회 실행, **<AMOUNT>**. 오늘 묻지 않고 쓸 수 있는 금액이 **<AFTER>** 남았습니다.\n\n지금 지갑이 판매자에게 지불합니다. 지갑 자체의 한도도 지키며, 묻지 않고 허용한 금액을 넘는 결제는 먼저 물어봅니다.",
        (3, 5): "**{0}** 실행에는 **<AMOUNT>**이 들어, 오늘 묻지 않고 쓸 수 있는 남은 **<LEFT>**보다 많습니다.\n\n한 번만 승인하려면 확인하고, 아니면 한도를 올리세요.",
        (4, 1): "보관함 **{0}**을(를) 삭제할까요?\n\n이전 버전을 남겨 두므로 되돌릴 수 있습니다. 확인하기 전에는 아무것도 삭제되지 않습니다.",
        (4, 2): "**{0}**을(를) 삭제했습니다. 이전 버전이 남아 있어 변경 내역에서 되돌릴 수 있습니다.",
        (5, 0): "**내 보관함:** {8}.",
    },
    wrong={3: "먼저 모델이나 컴퓨팅 페이지를 연 다음 실행을 요청하세요.", 4: "먼저 삭제할 보관함을 연 다음 다시 요청하세요."},
    sign_in="그러려면 **Prism ID**가 필요합니다. 먼저 이 기기에서 로그인하세요. 키는 이 기기를 떠나지 않습니다.",
    invalid="Q가 그 요청을 읽지 못했습니다.",
    draft="초안입니다. 확인하기 전에는 아무것도 바뀌지 않습니다.",
    done="완료했습니다. Prism ID로 서명되어 변경 내역에 있습니다.",
    title={0: "시작하기", 1: "이 페이지 질문", 2: "새 보관함", 3: "모델 실행", 4: "보관함 삭제", 5: "내 보관함"},
    steps={0: "이 페이지를 읽음", 1: "페이지를 읽고 변경 초안 작성", 2: "권한 확인, Prism ID로 서명", 3: "Prism ID를 찾음",
           4: "허용 범위 확인", 5: "한도 확인", 6: "이 페이지를 읽음", 7: "요청을 읽지 못함"},
    agent=("에이전트를 위해서는 그렇게 할 수 없습니다. 에이전트에게 허용된 것: **", "**. 필요한 것: **", "**.\n\n에이전트가 할 수 있는 일은 본인만 Prism ID로 서명해 바꿀 수 있습니다."),
    you=("아직 그렇게 할 수 없습니다. 저에게 허용된 것: **", "**. 필요한 것: **", "**.\n\n메시지 입력창 아래의 권한에서 바꿀 수 있으며, Prism ID로 서명됩니다."),
)

T["hi"] = dict(
    lp=["अभी आपकी ओर से कुछ नहीं", "केवल पढ़ना और समझाना", "बदलावों का मसौदा, जिन्हें आप पक्का करें", "आपकी तय सीमा में खुद करना"],
    lpy=["अभी आपकी ओर से कुछ नहीं", "केवल पढ़ना और समझाना", "बदलावों का मसौदा, जिन्हें आप पक्का करें", "आपकी तय सीमा में खुद करना"],
    need={2: "बदलावों का मसौदा", 3: "बदलावों का मसौदा", 4: "खुद करना", 5: "आपकी अपनी चीज़ें पढ़ना", "more": "ज़्यादा अनुमति"},
    explain={
        0: "**HoloHub** वह जगह है जहाँ आप खुले AI मॉडल, स्टोरेज और कंप्यूट ढूँढते, इस्तेमाल करते और साझा करते हैं।\n\n- **मॉडल:** खुले मॉडल, हर एक लाते समय इसी डिवाइस पर जाँचा जाता है\n- **स्टोरेज:** वॉल्ट जो आपकी फ़ाइलें आपके चुने प्रदाता के पास रखते हैं\n- **कंप्यूट:** मॉडल चलाएँ और आपकी तय सीमा में जितना इस्तेमाल, उतना भुगतान\n\nकोई भी खोलें और मुझसे पूछें।",
        1: "यह **खुले मॉडलों** की सूची है। हर पंक्ति एक मॉडल है: नाम, बनाने वाला, काम और कितनी बार डाउनलोड हुआ।\n\nखोज में लिखकर सूची छोटी करें, या कोई मॉडल खोलकर मुझसे समझाने को कहें।",
        2: "**{0}** {1} का मॉडल है, {2} के लिए।\n\n- **आकार:** {4}\n- **लाइसेंस:** {3}\n- **डाउनलोड:** {5}\n\nआप जो भी फ़ाइल लाते हैं, इस्तेमाल से पहले इसी डिवाइस पर उसके फ़िंगरप्रिंट से जाँची जाती है। मुझसे चलाने को कहें, मैं आपकी तय सीमा में चला दूँगा।",
        3: "यह **स्टोरेज** है: वॉल्ट जो आपकी फ़ाइलें आपके चुने प्रदाता के पास रखते हैं।\n\nहर फ़ाइल वापस पढ़ते समय इसी डिवाइस पर जाँची जाती है। मुझसे नया वॉल्ट बनाने को कहें।",
        4: "**{0}** {1} का वॉल्ट है।\n\nइसमें {4} है। हर फ़ाइल पढ़ते समय इसी डिवाइस पर जाँची जाती है।",
        5: "यह **कंप्यूट** है: अपनी चुनी मशीन पर मॉडल चलाएँ और तय सीमा में जितना इस्तेमाल, उतना भुगतान करें।\n\nकोई मॉडल खोलें और मुझसे चलाने को कहें।",
        6: "**HoloHub** वह जगह है जहाँ आप खुले AI मॉडल, स्टोरेज और कंप्यूट ढूँढते, इस्तेमाल करते और साझा करते हैं। किसी भी पेज के बारे में पूछें।",
        7: "आप **Hologram** पर हैं, इस ब्राउज़र में आपका अपना कंप्यूटर। मैं Q हूँ, वही Q जो holohub.io पर है: मुझसे पूछें कि कोई चीज़ क्या है, या आप यहाँ क्या कर सकते हैं।",
    },
    say={
        (0, 0): "मैं **Q** हूँ। मुझे पता है कि इस पेज पर क्या है और इस डिवाइस पर आपका क्या है।\n\n- **समझाना:** यहाँ कुछ भी क्या है, पूछें\n- **बनाना:** नया वॉल्ट बनाने को कहें\n- **चलाना:** तय सीमा में मॉडल चलाने को कहें\n\nअपने शब्दों में पूछें।",
        (2, 1): "यह **<NAME>** नाम के नए वॉल्ट का मसौदा है।\n\nयह निजी है और अभी इसमें कोई फ़ाइल नहीं है। आपके पक्का करने तक कुछ नहीं बनेगा।",
        (2, 2): "हो गया। आपका वॉल्ट **<NAME>** बन गया है और इस डिवाइस पर आपकी Prism ID से हस्ताक्षरित है।\n\nआप इसे नीचे से, या बाद में अपने बदलावों से पलट सकते हैं।",
        (3, 1): "**{0}** को एक बार चलाने में **<AMOUNT>** लगते हैं। पक्का करें, तो मैं मंज़ूरी दे दूँगा।",
        (3, 2): "मंज़ूर: **{0}** का एक रन **<AMOUNT>** में। आज बिना पूछे खर्च करने को आपके पास **<AFTER>** बचे हैं।\n\nआपका वॉलेट अब विक्रेता को भुगतान करता है, अपनी सीमाओं में भी, और अगर भुगतान बिना पूछे की सीमा से ऊपर हो तो पहले आपसे पूछता है।",
        (3, 5): "**{0}** चलाने में **<AMOUNT>** लगते हैं, जो आज बिना पूछे खर्च के लिए बचे **<LEFT>** से ज़्यादा है।\n\nएक बार मंज़ूरी के लिए पक्का करें, या अपनी सीमा बढ़ाएँ।",
        (4, 1): "वॉल्ट **{0}** हटाएँ?\n\nमैं इसका पिछला संस्करण रखूँगा, इसलिए आप इसे पलट सकते हैं। आपके पक्का करने तक कुछ नहीं हटेगा।",
        (4, 2): "**{0}** हटा दिया। इसका पिछला संस्करण रखा है, आप अपने बदलावों से इसे पलट सकते हैं।",
        (5, 0): "**आपके वॉल्ट:** {8}।",
    },
    wrong={3: "पहले कोई मॉडल या कंप्यूट खोलें, फिर मुझसे चलाने को कहें।", 4: "पहले वह वॉल्ट खोलें जिसे हटाना है, फिर दोबारा कहें।"},
    sign_in="इसके लिए आपकी **Prism ID** चाहिए। पहले इस डिवाइस पर साइन इन करें: आपकी कुंजी इसे कभी नहीं छोड़ती।",
    invalid="Q यह अनुरोध नहीं पढ़ सका।",
    draft="यह मसौदा है। आपके पक्का करने तक कुछ नहीं बदलेगा।",
    done="हो गया। यह आपकी Prism ID से हस्ताक्षरित है और आपके बदलावों में है।",
    title={0: "शुरुआत", 1: "इस पेज के बारे में", 2: "नया वॉल्ट", 3: "मॉडल चलाना", 4: "वॉल्ट हटाना", 5: "आपके वॉल्ट"},
    steps={0: "यह पेज पढ़ा", 1: "पेज पढ़ा, बदलाव का मसौदा बनाया", 2: "आपकी अनुमति जाँची, Prism ID से हस्ताक्षर", 3: "आपकी Prism ID ढूँढी",
           4: "जाँचा कि आप मुझे क्या करने देते हैं", 5: "आपकी सीमा जाँची", 6: "यह पेज पढ़ा", 7: "अनुरोध नहीं पढ़ सका"},
    agent=("मैं यह किसी एजेंट के लिए नहीं कर सकता। एजेंटों को अनुमति है: **", "**। इसके लिए चाहिए: **", "**।\n\nएजेंट क्या कर सकते हैं, यह केवल व्यक्ति अपनी Prism ID से हस्ताक्षर करके बदल सकता है।"),
    you=("मैं अभी यह नहीं कर सकता। आपने मुझे अनुमति दी है: **", "**। इसके लिए चाहिए: **", "**।\n\nआप इसे संदेश बॉक्स के नीचे की अनुमति से बदल सकते हैं, आपकी Prism ID से हस्ताक्षरित।"),
)

T["ar"] = dict(
    lp=["لا شيء نيابةً عنك بعد", "القراءة والشرح فقط", "إعداد مسودات تغييرات تؤكدها أنت", "التصرف وحدهم ضمن الحدود التي تضعها"],
    lpy=["لا شيء نيابةً عنك بعد", "القراءة والشرح فقط", "إعداد مسودات تغييرات تؤكدها أنت", "التصرف وحدي ضمن الحدود التي تضعها"],
    need={2: "إعداد مسودات التغييرات", 3: "إعداد مسودات التغييرات", 4: "التصرف وحده", 5: "قراءة أشيائك الخاصة", "more": "صلاحيات أكثر"},
    explain={
        0: "**HoloHub** هو المكان الذي تجد فيه نماذج الذكاء الاصطناعي المفتوحة والتخزين والحوسبة، وتستخدمها وتشاركها.\n\n- **النماذج:** نماذج مفتوحة، يُتحقَّق من كل منها على هذا الجهاز عند جلبه\n- **التخزين:** خزائن تحفظ ملفاتك لدى أي مزوّد تختاره\n- **الحوسبة:** شغّل نموذجًا وادفع حسب الاستخدام، ضمن الحد الذي تضعه\n\nافتح أيًّا منها واسألني عنه.",
        1: "هذه قائمة **النماذج المفتوحة**. كل صف نموذج واحد: اسمه، ومن صنعه، وما يفعله، وكم مرة يُنزَّل.\n\nاكتب في حقل البحث لتضييقها، أو افتح نموذجًا واطلب مني شرحه.",
        2: "**{0}** نموذج من {1} لمهمة {2}.\n\n- **الحجم:** {4}\n- **الترخيص:** {3}\n- **التنزيلات:** {5}\n\nكل ملف تجلبه يُتحقَّق منه على هذا الجهاز ببصمته قبل استخدامه. اطلب مني تشغيله وسأفعل، ضمن الحد الذي تضعه.",
        3: "هذا **التخزين**: خزائن تحفظ ملفاتك لدى أي مزوّد تختاره.\n\nيُتحقَّق من كل ملف على هذا الجهاز عند قراءته. اطلب مني إنشاء خزنة جديدة.",
        4: "**{0}** خزنة يملكها {1}.\n\nتحتوي على {4}. يُتحقَّق من كل ملف فيها على هذا الجهاز عند قراءته.",
        5: "هذه **الحوسبة**: شغّل نموذجًا على جهاز تختاره وادفع حسب الاستخدام، ضمن الحد الذي تضعه.\n\nافتح نموذجًا واطلب مني تشغيله.",
        6: "**HoloHub** هو المكان الذي تجد فيه نماذج الذكاء الاصطناعي المفتوحة والتخزين والحوسبة، وتستخدمها وتشاركها. اسألني عن أي صفحة.",
        7: "أنت في **Hologram**، حاسوبك الخاص داخل هذا المتصفح. أنا Q، نفسه الموجود في holohub.io: اسألني ما هذا الشيء أو ما الذي يمكنك فعله هنا.",
    },
    say={
        (0, 0): "أنا **Q**. أعرف ما في هذه الصفحة وما يخصك على هذا الجهاز.\n\n- **الشرح:** اسأل عن أي شيء هنا\n- **الإنشاء:** اطلب مني خزنة جديدة\n- **التشغيل:** اطلب مني تشغيل نموذج، ضمن الحد الذي تضعه\n\nاسأل بكلماتك.",
        (2, 1): "هذه مسودة خزنة جديدة باسم **<NAME>**.\n\nإنها خاصة بك ولا تحتوي ملفات بعد. لا يُنشأ شيء حتى تؤكد.",
        (2, 2): "تم. أُنشئت خزنتك **<NAME>** ووُقِّعت بمعرّف Prism ID الخاص بك على هذا الجهاز.\n\nيمكنك التراجع أدناه، أو لاحقًا من تغييراتك.",
        (3, 1): "تشغيل **{0}** مرة واحدة يكلّف **<AMOUNT>**. أكّد وسأوافق عليه.",
        (3, 2): "تمت الموافقة: تشغيل واحد لـ **{0}** مقابل **<AMOUNT>**. بقي لك اليوم **<AFTER>** للإنفاق دون سؤالك.\n\nتدفع محفظتك الآن للبائع، ضمن حدودها أيضًا، وتسألك أولًا إذا تجاوز الدفع ما تسمح به دون سؤال.",
        (3, 5): "تشغيل **{0}** يكلّف **<AMOUNT>**، أكثر من **<LEFT>** المتبقية لك اليوم للإنفاق دون سؤالك.\n\nأكّد للموافقة مرة واحدة، أو ارفع حدّك.",
        (4, 1): "هل تريد حذف الخزنة **{0}**؟\n\nسأحتفظ بنسختها السابقة، لذا يمكنك التراجع. لا يُحذف شيء حتى تؤكد.",
        (4, 2): "حُذفت **{0}**. نسختها السابقة محفوظة، لذا يمكنك التراجع من تغييراتك.",
        (5, 0): "**خزائنك:** {8}.",
    },
    wrong={3: "افتح نموذجًا أو صفحة الحوسبة أولًا، ثم اطلب مني تشغيله.", 4: "افتح الخزنة التي تريد حذفها أولًا، ثم اطلب مني مرة أخرى."},
    sign_in="يتطلب ذلك **Prism ID** الخاص بك. سجّل الدخول على هذا الجهاز أولًا: مفتاحك لا يغادره أبدًا.",
    invalid="لم يتمكن Q من قراءة هذا الطلب.",
    draft="هذه مسودة. لا يتغير شيء حتى تؤكد.",
    done="تم. موقَّع بمعرّف Prism ID ومدرج في تغييراتك.",
    title={0: "البداية", 1: "سؤال عن الصفحة", 2: "خزنة جديدة", 3: "تشغيل نموذج", 4: "حذف خزنة", 5: "خزائنك"},
    steps={0: "قرأت هذه الصفحة", 1: "قرأت الصفحة وأعددت مسودة تغيير", 2: "تحققت من صلاحيتك، موقَّع بـ Prism ID", 3: "بحثت عن Prism ID الخاص بك",
           4: "تحققت مما تسمح لي به", 5: "تحققت من حدّك", 6: "قرأت هذه الصفحة", 7: "تعذّر قراءة الطلب"},
    agent=("لا أستطيع فعل ذلك لوكيل. المسموح للوكلاء: **", "**. المطلوب لهذا: **", "**.\n\nوحده الشخص يستطيع تغيير ما يُسمح للوكلاء به، موقَّعًا بمعرّف Prism ID الخاص به."),
    you=("لا أستطيع فعل ذلك بعد. أنت تسمح لي بـ: **", "**. المطلوب لهذا: **", "**.\n\nيمكنك تغيير ذلك من المستوى أسفل مربع الرسالة، موقَّعًا بمعرّف Prism ID الخاص بك."),
)


T["uk"] = dict(
    lp=["поки нічого від вашого імені", "лише читати й пояснювати", "готувати зміни, які ви підтверджуєте", "діяти самостійно у ваших межах"],
    lpy=["поки нічого від вашого імені", "лише читати й пояснювати", "готувати зміни, які ви підтверджуєте", "діяти самостійно у ваших межах"],
    need={2: "готувати зміни", 3: "готувати зміни", 4: "діяти самостійно", 5: "читати ваші дані", "more": "більше"},
    explain={
        0: "**HoloHub** — місце, де можна знайти, використовувати й поширювати відкриті моделі ШІ, сховища та обчислення.\n\n- **Моделі:** відкриті моделі, кожну перевіряють на цьому пристрої під час завантаження\n- **Сховища:** сховища ваших файлів у будь-якого постачальника, якого ви оберете\n- **Обчислення:** запускайте модель і платіть за використання в межах вашого ліміту\n\nВідкрийте будь-який розділ і запитайте мене про нього.",
        1: "Це список **відкритих моделей**. Кожен рядок — одна модель: назва, автор, що вона робить і як часто її завантажують.\n\nПочніть вводити в пошуку, щоб звузити список, або відкрийте модель і попросіть мене пояснити її.",
        2: "**{0}** — модель від {1} для завдання «{2}».\n\n- **Розмір:** {4}\n- **Ліцензія:** {3}\n- **Завантаження:** {5}\n\nКожен файл, який ви завантажуєте, перевіряють на цьому пристрої за відбитком перед використанням. Попросіть мене запустити її, і я запущу в межах вашого ліміту.",
        3: "Це **Сховища**: сховища ваших файлів у будь-якого постачальника, якого ви оберете.\n\nКожен файл перевіряють на цьому пристрої під час читання. Попросіть мене створити нове сховище.",
        4: "**{0}** — сховище, що належить {1}.\n\nУ ньому {4}. Кожен файл перевіряють на цьому пристрої під час читання.",
        5: "Це **Обчислення**: запускайте модель на обраній машині й платіть за використання в межах вашого ліміту.\n\nВідкрийте модель і попросіть мене запустити її.",
        6: "**HoloHub** — місце, де можна знайти, використовувати й поширювати відкриті моделі ШІ, сховища та обчислення. Запитайте мене про будь-яку сторінку.",
        7: "Ви в **Hologram**, своєму комп'ютері в цьому браузері. Я Q, той самий Q, що й на holohub.io: запитайте, що це таке або що тут можна зробити.",
    },
    say={
        (0, 0): "Я **Q**. Я знаю, що на цій сторінці і що належить вам на цьому пристрої.\n\n- **Пояснити:** запитайте, що тут що\n- **Створити:** попросіть нове сховище\n- **Запустити:** попросіть запустити модель у межах вашого ліміту\n\nПитайте своїми словами.",
        (2, 1): "Ось чернетка нового сховища **<NAME>**.\n\nВоно особисте й поки без файлів. Нічого не створюється, доки ви не підтвердите.",
        (2, 2): "Готово. Ваше сховище **<NAME>** створено й підписано вашим Prism ID на цьому пристрої.\n\nЦе можна скасувати нижче або пізніше у ваших змінах.",
        (3, 1): "Один запуск **{0}** коштує **<AMOUNT>**. Підтвердьте, і я схвалю його.",
        (3, 2): "Схвалено: один запуск **{0}** за **<AMOUNT>**. Сьогодні у вас лишилося **<AFTER>**, які можна витрачати без запиту.\n\nВаш гаманець зараз платить продавцеві, теж у своїх межах, і спершу запитає вас, якщо платіж більший за те, що ви дозволили без запиту.",
        (3, 5): "Запуск **{0}** коштує **<AMOUNT>**, більше, ніж **<LEFT>**, які у вас лишилися сьогодні для витрат без запиту.\n\nПідтвердьте, щоб схвалити один раз, або підвищте ліміт.",
        (4, 1): "Видалити сховище **{0}**?\n\nЯ збережу його попередню версію, тож це можна скасувати. Нічого не видаляється, доки ви не підтвердите.",
        (4, 2): "**{0}** видалено. Попередню версію збережено, тож це можна скасувати у ваших змінах.",
        (5, 0): "**Ваші сховища:** {8}.",
    },
    wrong={3: "Спершу відкрийте модель або Обчислення, потім попросіть мене її запустити.", 4: "Спершу відкрийте сховище, яке хочете видалити, потім попросіть знову."},
    sign_in="Для цього потрібен ваш **Prism ID**. Спершу увійдіть на цьому пристрої: ваш ключ ніколи його не залишає.",
    invalid="Q не зміг прочитати цей запит.",
    draft="Ось чернетка. Нічого не зміниться, доки ви не підтвердите.",
    done="Готово. Підписано вашим Prism ID і додано до ваших змін.",
    title={0: "Початок", 1: "Питання про сторінку", 2: "Нове сховище", 3: "Запуск моделі", 4: "Видалення сховища", 5: "Ваші сховища"},
    steps={0: "Прочитав цю сторінку", 1: "Прочитав сторінку, підготував зміну", 2: "Перевірив ваш рівень, підписано Prism ID", 3: "Шукав ваш Prism ID",
           4: "Перевірив, що ви мені дозволяєте", 5: "Перевірив ваш ліміт", 6: "Прочитав цю сторінку", 7: "Не зміг прочитати запит"},
    agent=("Я не можу зробити це для агента. Агентам дозволено: **", "**. Для цього потрібно: **", "**.\n\nЛише людина може змінити, що дозволено агентам, підписавши це своїм Prism ID."),
    you=("Поки я не можу цього зробити. Ви дозволяєте мені: **", "**. Для цього потрібно: **", "**.\n\nЦе можна змінити в рівні під полем повідомлення, підписавши вашим Prism ID."),
)

T["ht"] = dict(
    lp=["anyen nan non ou pou kounye a", "li epi eksplike sèlman", "prepare chanjman ou konfime", "aji poukont yo nan limit ou mete"],
    lpy=["anyen nan non ou pou kounye a", "li epi eksplike sèlman", "prepare chanjman ou konfime", "aji poukont mwen nan limit ou mete"],
    need={2: "prepare chanjman", 3: "prepare chanjman", 4: "aji poukont li", 5: "li bagay pa ou", "more": "plis"},
    explain={
        0: "**HoloHub** se kote ou jwenn, itilize epi pataje modèl IA ouvè, depo ak kalkil.\n\n- **Modèl:** modèl ouvè, chak verifye sou aparèy sa a lè ou telechaje l\n- **Depo:** kòf ki kenbe fichye ou yo ak nenpòt founisè ou chwazi\n- **Kalkil:** fè yon modèl mache epi peye pou chak itilizasyon, nan limit ou mete\n\nLouvri nenpòt ladan yo epi mande m sou li.",
        1: "Sa a se lis **modèl ouvè** yo. Chak liy se yon modèl: non li, ki moun ki fè l, sa li fè ak konbyen fwa yo telechaje l.\n\nEkri nan chan rechèch la pou redui lis la, oswa louvri yon modèl epi mande m eksplike l.",
        2: "**{0}** se yon modèl {1} pou {2}.\n\n- **Gwosè:** {4}\n- **Lisans:** {3}\n- **Telechajman:** {5}\n\nChak fichye ou telechaje verifye sou aparèy sa a ak anprent li anvan yo sèvi avè l. Mande m lanse l, epi m ap fè l, nan limit ou mete.",
        3: "Sa a se **Depo**: kòf ki kenbe fichye ou yo ak nenpòt founisè ou chwazi.\n\nChak fichye verifye sou aparèy sa a lè yo li l ankò. Mande m kreye yon nouvo kòf pou ou.",
        4: "**{0}** se yon kòf {1} posede.\n\nLi kenbe {4}. Chak fichye ladan l verifye sou aparèy sa a lè yo li l.",
        5: "Sa a se **Kalkil**: fè yon modèl mache sou yon machin ou chwazi epi peye pou chak itilizasyon, nan limit ou mete.\n\nLouvri yon modèl epi mande m lanse l.",
        6: "**HoloHub** se kote ou jwenn, itilize epi pataje modèl IA ouvè, depo ak kalkil. Mande m sou nenpòt paj.",
        7: "Ou sou **Hologram**, pwòp òdinatè ou nan navigatè sa a. Mwen se Q, menm Q ki sou holohub.io: mande m kisa yon bagay ye, oswa sa ou ka fè isit la.",
    },
    say={
        (0, 0): "Mwen se **Q**. Mwen konnen sa ki sou paj sa a ak sa ki pou ou sou aparèy sa a.\n\n- **Eksplike:** mande kisa nenpòt bagay isit la ye\n- **Kreye:** mande m prepare yon nouvo kòf\n- **Lanse:** mande m fè yon modèl mache, nan limit ou mete\n\nMande nan pwòp mo pa ou.",
        (2, 1): "Men yon bouyon yon nouvo kòf ki rele **<NAME>**.\n\nLi prive pou ou epi li pa gen fichye ankò. Anyen pa kreye toutotan ou pa konfime.",
        (2, 2): "Fini. Kòf ou **<NAME>** kreye epi siyen ak Prism ID ou sou aparèy sa a.\n\nOu ka defèt li anba a, oswa pita nan chanjman ou yo.",
        (3, 1): "Lanse **{0}** yon fwa koute **<AMOUNT>**. Konfime epi m ap apwouve l.",
        (3, 2): "Apwouve: yon lansman **{0}** pou **<AMOUNT>**. Ou gen **<AFTER>** ki rete jodi a pou depanse san yo pa mande w.\n\nPòtfèy ou peye vandè a kounye a, anba pwòp limit li tou, epi li mande w anvan si peman an pi wo pase sa ou kite pase san mande.",
        (3, 5): "Lanse **{0}** koute **<AMOUNT>**, plis pase **<LEFT>** ki rete jodi a pou depanse san yo pa mande w.\n\nKonfime pou apwouve l yon fwa, oswa ogmante limit ou.",
        (4, 1): "Efase kòf **{0}** la?\n\nMwen kenbe vèsyon anvan li, kidonk ou ka defèt sa. Anyen pa efase toutotan ou pa konfime.",
        (4, 2): "Efase **{0}**. Vèsyon anvan li kenbe, kidonk ou ka defèt sa nan chanjman ou yo.",
        (5, 0): "**Kòf ou yo:** {8}.",
    },
    wrong={3: "Louvri yon modèl oswa Kalkil anvan, epi mande m lanse l.", 4: "Louvri kòf ou vle efase a anvan, epi mande m ankò."},
    sign_in="Sa bezwen **Prism ID** ou. Konekte sou aparèy sa a anvan: kle ou pa janm kite l.",
    invalid="Q pa t ka li demann sa a.",
    draft="Men yon bouyon. Anyen pa chanje toutotan ou pa konfime.",
    done="Fini. Li siyen ak Prism ID ou epi li nan lis chanjman ou yo.",
    title={0: "Kòmanse", 1: "Kesyon sou paj la", 2: "Nouvo kòf", 3: "Lanse yon modèl", 4: "Efase yon kòf", 5: "Kòf ou yo"},
    steps={0: "Li paj sa a", 1: "Li paj sa a, prepare yon chanjman", 2: "Tcheke nivo ou, siyen ak Prism ID ou", 3: "Chèche Prism ID ou",
           4: "Tcheke sa ou kite m fè", 5: "Tcheke limit ou", 6: "Li paj sa a", 7: "Pa t ka li demann lan"},
    agent=("Mwen pa ka fè sa pou yon ajan. Yo kite ajan yo: **", "**. Sa bezwen: **", "**.\n\nSe sèlman moun nan ki ka chanje sa ajan yo ka fè, siyen ak Prism ID li."),
    you=("Mwen pa ka fè sa pou kounye a. Ou kite m: **", "**. Sa bezwen: **", "**.\n\nOu ka chanje sa nan nivo ki anba bwat mesaj la, siyen ak Prism ID ou."),
)

# Words that tell the languages apart, after the script: each hit counts for its language, the most hits wins, English
# on a tie or none. Lower case, as the panel sends them. Kana says Japanese before anything else is counted.
LANG_WORDS = {
    "en": ["the ", "what", "explain", "this", "is ", "how ", "my ", "run ", "run", "delete", "make", "new ", "please", "model"],
    "es": ["¿", "¡", "ñ", "qué", "cómo", "el ", "los ", "las ", "es ", "este ", "esta ", "esto", "ejecut", "ejecút", "bóveda", "borra",
           "cuéntame", "nuev", "por favor", "prueba", "muéstrame", "modelo", "explica"],
    "fr": ["qu'", "c'est", "est-ce", "le ", "les ", "des ", "une ", "ce ", "cette", "ê", "è", "à ", "ç", "supprim", "coffre", "explique",
           "décri", "nouve", "crée", "lance", "exécute", "essaie", "modèle"],
    "de": ["ist ", "der ", "die ", "das ", "ein", "ä", "ö", "ü", "ß", "lösch", "tresor", "erklär", "beschreib", "neu", "erstell", "starte",
           "ausführ", "probier", "dieses", "modell ", "modell"],
    "pt": ["ã", "õ", "ç", "você", "o que", "é ", "um ", "uma ", "cofre", "exclu", "apag", "descrev", "novo", "nova", "cria", "executa",
           "experimenta", "explica", "modelo", "este ", "esta "],
    "it": ["è", "cos'", "il ", "che ", "questo", "questa", "caveau", "cancella", "spiega", "descrivi", "nuov", "esegui", "prova", "modello"],
    # Klingon from Okrand's published words only; Hawaiian by its ʻokina and long vowels, and common words.
    "tlh": ["nuq", "'oh ", "'e'", "vam", "yiqij", "yiqapmoh", "yijang", "yinej", "qatlh", "chay'", "jatlh"],
    "haw": ["ʻ", "ā", "ē", "ī", "ō", "ū", "he aha", "kēia", "wehewehe", "ʻo ", " ka ", "mahalo"],
    # Ukrainian only: its own letters and words Russian does not use. Any of them says Ukrainian, as kana says Japanese.
    "uk": ["і", "ї", "є", "ґ", "що", "це ", "цей", "цю ", "сховищ", "перевір"],
    # Haitian Creole, from the words session's glossary (kòf, verifye) and common words French does not write so.
    "ht": ["kòf", "verifye", "kisa", "sa a", "eksplike", "mwen", "nouvo", "kreye", "efase", "lanse", "egzekite", "ki ", "yon ", "mache"],
}
# Scripts, by the first bytes of their letters in UTF-8.
SCRIPT_BYTES = {
    "ru": [b"\xd0", b"\xd1"],
    "ar": [b"\xd8", b"\xd9", b"\xda", b"\xdb"],
    "hi": [b"\xe0\xa4", b"\xe0\xa5"],
    "ko": [b"\xea", b"\xeb", b"\xec", b"\xed"],
    "ja": [b"\xe3\x81", b"\xe3\x82", b"\xe3\x83"],
    "zh": [b"\xe4", b"\xe5", b"\xe6", b"\xe7", b"\xe8", b"\xe9"],
}


# Each further language is one file, langs/<code>.py: its answers (T), its words (WORDS), any script of its own
# (SCRIPT), whether its words decide it alone (DECISIVE, in the order below), and its words for each intent (INTENT,
# read by gen_q.py). The panel's words (UI) are read by ui_texts.py.
import importlib.util as _iu, pathlib as _pl
LANG_FILES = {}
for _f in sorted((_pl.Path(__file__).parent / "langs").glob("*.py")):
    _spec = _iu.spec_from_file_location(f"qlang_{_f.stem}", _f)
    _m = _iu.module_from_spec(_spec); _spec.loader.exec_module(_m)
    _code = _m.CODE
    assert _code in LANGS, _code
    LANG_FILES[_code] = _m
    T[_code] = _m.T
    LANG_WORDS[_code] = list(_m.WORDS)
    if getattr(_m, "SCRIPT", None): SCRIPT_BYTES[_code] = list(_m.SCRIPT)
# Decided first, in this order: kana; Ukrainian's own letters; Traditional characters; Vietnamese letters; Urdu's
# own letters before Persian's (Urdu writes Persian's too); Marathi's own words before Hindi is counted.
DECISIVE = [l for l in ["ja", "uk", "zh-Hant", "vi", "ur", "fa", "mr"] if l in ("ja", "uk") or getattr(LANG_FILES.get(l), "DECISIVE", False)]

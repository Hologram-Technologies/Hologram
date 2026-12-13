CODE = "ha"
DECISIVE = False
SCRIPT = []
# Hausa's own hooked letters, and common words no other language here writes.
WORDS = ["ƙ", "ɗ", "ɓ", "menene", "mene ne", "wannan", "bayyana", "ƙirƙir", "ma'aji", "sabon ", "gudanar", "share wannan", "cikin", "shafi",
         "samfuri", "da shi", "don allah", "ina da"]
INTENT = {
    "delete": ["share wannan", "share ma'aji", "goge"],
    "vault": ["ma'aji", "ma'ajiy"],
    "this": ["wannan"],
    "new": ["sabon ", "sabuwa", "ƙirƙir"],
    "mine": ["ma'ajina", "ma'ajiyata", "ma'ajiyoyina", "me nake da"],
    "run": ["gudanar", "gwada"],
    "explain": ["bayyana", "menene", "mene ne", "faɗa min", "yi bayani"],
}
T = dict(
    lp=["babu abin da aka yi a madadinka tukuna", "karantawa da bayani kawai", "shirya canje-canjen da kake tabbatarwa", "yin aiki da kansu cikin iyakar da ka sa"],
    lpy=["babu abin da aka yi a madadinka tukuna", "karantawa da bayani kawai", "shirya canje-canjen da kake tabbatarwa", "yin aiki da kaina cikin iyakar da ka sa"],
    need={2: "shirya canje-canje", 3: "shirya canje-canje", 4: "yin aiki da kansa", 5: "karanta abubuwanka", "more": "ƙarin izini"},
    explain={
        0: "**HoloHub** wuri ne da kake samu, amfani da kuma raba buɗaɗɗun samfurorin AI, ma'ajiya da lissafi.\n\n- **Samfurori:** buɗaɗɗun samfurori, kowanne ana duba shi a wannan na'ura yayin da kake ɗauko shi\n- **Ma'ajiya:** ma'ajai masu riƙe fayilolinka a wurin kowane mai samarwa da ka zaɓa\n- **Lissafi:** gudanar da samfuri ka biya duk lokacin amfani, cikin iyakar da ka sa\n\nBuɗe kowanne daga cikinsu ka tambaye ni game da shi.",
        1: "Wannan jerin **buɗaɗɗun samfurori** ne. Kowane layi samfuri ɗaya ne: sunansa, wanda ya yi shi, abin da yake yi da yawan saukar da shi.\n\nRubuta a akwatin bincike don taƙaita jerin, ko buɗe samfuri ka ce in bayyana shi.",
        2: "**{0}** samfuri ne na {1} don {2}.\n\n- **Girma:** {4}\n- **Lasisi:** {3}\n- **Saukarwa:** {5}\n\nKowane fayil nasa da ka ɗauko ana duba shi a wannan na'ura da sawun yatsansa kafin a yi amfani da shi. Ka ce in gudanar da shi, zan yi, cikin iyakar da ka sa.",
        3: "Wannan **Ma'ajiya** ce: ma'ajai masu riƙe fayilolinka a wurin kowane mai samarwa da ka zaɓa.\n\nAna duba kowane fayil a wannan na'ura idan aka sake karanta shi. Ka ce in ƙirƙira maka sabon ma'aji.",
        4: "**{0}** ma'aji ne mallakar {1}.\n\nYana riƙe da {4}. Ana duba kowane fayil a cikinsa a wannan na'ura yayin da ake karanta shi.",
        5: "Wannan **Lissafi** ne: gudanar da samfuri a injin da ka zaɓa ka biya duk lokacin amfani, cikin iyakar da ka sa.\n\nBuɗe samfuri ka ce in gudanar da shi.",
        6: "**HoloHub** wuri ne da kake samu, amfani da kuma raba buɗaɗɗun samfurorin AI, ma'ajiya da lissafi. Tambaye ni game da kowane shafi.",
        7: "Kana kan **Hologram**, kwamfutarka ta kanka a cikin wannan burauza. Ni ne Q, Q ɗin da ke holohub.io: tambaye ni menene wani abu, ko me za ka iya yi a nan.",
    },
    say={
        (0, 0): "Ni ne **Q**. Na san abin da ke wannan shafi da abin da ke naka a wannan na'ura.\n\n- **Bayani:** tambayi menene kowane abu a nan\n- **Ƙirƙira:** ka ce in shirya maka sabon ma'aji\n- **Gudanarwa:** ka ce in gudanar da samfuri, cikin iyakar da ka sa\n\nTambaya da kalmominka.",
        (2, 1): "Ga daftarin sabon ma'aji mai suna **<NAME>**.\n\nNaka ne kai kaɗai kuma babu fayil a ciki tukuna. Ba za a ƙirƙiri komai ba sai ka tabbatar.",
        (2, 2): "An gama. An ƙirƙiri ma'ajinka **<NAME>** kuma an sa hannu da Prism ID ɗinka a wannan na'ura.\n\nZa ka iya soke shi a ƙasa, ko daga baya daga canje-canjenka.",
        (3, 1): "Gudanar da **{0}** sau ɗaya yana kashe **<AMOUNT>**. Ka tabbatar zan amince da shi.",
        (3, 2): "An amince: gudanarwa ɗaya ta **{0}** kan **<AMOUNT>**. Kana da sauran **<AFTER>** yau da za ka kashe ba tare da an tambaye ka ba.\n\nJakar kuɗinka tana biyan mai sayarwa yanzu, ita ma cikin iyakokinta, kuma tana tambayarka da farko idan biyan ya wuce abin da kake barin ya wuce ba tare da tambaya ba.",
        (3, 5): "Gudanar da **{0}** yana kashe **<AMOUNT>**, fiye da **<LEFT>** da suka rage maka yau don kashewa ba tare da an tambaye ka ba.\n\nKa tabbatar don amincewa sau ɗaya, ko ka ɗaga iyakarka.",
        (4, 1): "A share ma'ajin **{0}**?\n\nIna riƙe tsohon sigarsa, don haka za ka iya soke wannan. Ba za a share komai ba sai ka tabbatar.",
        (4, 2): "An share **{0}**. An riƙe tsohon sigarsa, don haka za ka iya soke wannan daga canje-canjenka.",
        (5, 0): "**Ma'ajinka:** {8}.",
    },
    wrong={3: "Da farko buɗe samfuri ko Lissafi, sannan ka ce in gudanar da shi.", 4: "Da farko buɗe ma'ajin da kake son sharewa, sannan ka sake tambayata."},
    sign_in="Wannan yana buƙatar **Prism ID** ɗinka. Da farko shiga a wannan na'ura: mabuɗinka ba ya taɓa barin ta.",
    invalid="Q bai iya karanta wannan buƙata ba.",
    draft="Ga daftari. Babu abin da zai canza sai ka tabbatar.",
    done="An gama. An sa hannu da Prism ID ɗinka kuma yana cikin jerin canje-canjenka.",
    title={0: "Farawa", 1: "Tambaya game da shafi", 2: "Sabon ma'aji", 3: "Gudanar da samfuri", 4: "Share ma'aji", 5: "Ma'ajinka"},
    steps={0: "Na karanta wannan shafi", 1: "Na karanta shafin, na shirya canji", 2: "Na duba matakinka, an sa hannu da Prism ID ɗinka", 3: "Na nemi Prism ID ɗinka",
           4: "Na duba abin da ka bar ni in yi", 5: "Na duba iyakarka", 6: "Na karanta wannan shafi", 7: "Ban iya karanta buƙatar ba"},
    agent=("Ba zan iya yin haka don wakili ba. An bar wakilai su: **", "**. Wannan yana buƙatar: **", "**.\n\nMutumin kaɗai ne zai iya canza abin da wakilai za su iya yi, da sa hannun Prism ID ɗinsa."),
    you=("Ba zan iya yin haka ba tukuna. Ka bar ni in: **", "**. Wannan yana buƙatar: **", "**.\n\nZa ka iya canza hakan daga matakin da ke ƙarƙashin akwatin saƙo, da sa hannun Prism ID ɗinka."),
)
UI = dict(
    machine="Fassarar na'ura, ba a duba ta ba tukuna.", none="babu tukuna",
    placeholder="Yaya zan taimaka da wannan shafi?", reply="Amsa", levels=["A kashe", "Karatu", "Rubutu", "Aiki"], notsigned="Ba a shiga ba",
    left=" sauran yau", empty="Yaya zan taimaka?", emptytext="Na san abin da ke wannan shafi da abin da ke naka a wannan na'ura. Yi tambaya, ko ka ce in yi wani abu.",
    private="Na wannan na'ura kawai", voice="Yi magana da Q", newchat="Sabuwar hira", changes="Canje-canjenka", close="Rufe", send="Aika", ask="Tambayi Q",
    whatmay="Abin da Q zai iya yi",
    listening="Ina saurara", heard="Ina tunani", speaking="Ina magana", voiceend="Gama", voicehint="Yi magana yadda ka saba. Ka iya katse ni kowane lokaci.",
    voiceloading="Ina shirya muryata", voicelocal="Ina ji kuma ina magana a wannan na'ura. Babu abin da ka faɗa da ke fita daga cikinta.",
    voiceinstall="Muryata tana aiki a wannan na'ura. Tana bukatar saukewa sau ɗaya na **{0} MB**, ana duba kowane yanki, sannan tana aiki ba tare da intanet ba.",
    voiceinstallyes="Samo murya", voicenotnow="Ba yanzu ba", voicetype="Rubuta maimakon haka",
    novoice="Muryata ba ta buɗe a wannan na'ura ba, kuma ban taɓa aika muryarka ko'ina ba. Rubuta maimakon haka.",
    voicetyped="Har yanzu ba na jin wannan harshe a wannan na'ura. Rubuta a ƙasa, ni kuma zan faɗi amsoshina da babbar murya.",
    voiceshown="Wannan na'ura ba ta da murya don wannan harshe, don haka ana nuna amsata, ba a faɗa ba.",
    levelsay=["Q ba ya amsa komai game da abubuwanka.", "Q yana karantawa yana bayani. Ba ya canza komai.", "Q yana shirya canje-canje. Kai ne kake tabbatar da kowanne.",
              "Q yana aiki da kansa cikin iyakokinka. Kafin sharewa yana tambayarka koyaushe."],
    chips={0: ["Menene HoloHub?"], 1: ["Bayyana wannan shafi"], 2: ["Bayyana wannan samfuri", "Gudanar da shi"], 3: ["Ƙirƙiri sabon ma'aji", "Me ke cikin ma'ajina?"],
           4: ["Bayyana wannan ma'aji", "Share wannan ma'aji"]},
)

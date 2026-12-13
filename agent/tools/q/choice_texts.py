"""The words of Q's question card, by language. When Q needs the person's decision (a draft to confirm, a run over the
limit, something above what Q may do) it asks in one card: each answer a row with its letter, a name and one line on
what follows, and a last row to tell Q something else instead. The kernel's view word answers them with the panel's
other words (gen_q.py, CHOICE_KEYS), so the shell writes none of them. Machine drafts, as the rest of Q's words are,
until a native speaker reads them; a row a language leaves out is English.
"""

CHOICE = {}
CHOICE["en"] = dict(
    yes="Confirm", yesnote="Q does it now, signed with your Prism ID. You can undo it.",
    no="Cancel", nonote="Nothing changes.",
    other="Something else", otherhint="Tell Q what to do instead",
    levelup="Choose what Q may do", levelupnote="Q can do this once you allow it.",
)
CHOICE["es"] = dict(
    yes="Confirmar", yesnote="Q lo hace ahora, firmado con tu Prism ID. Puedes deshacerlo.",
    no="Cancelar", nonote="No cambia nada.",
    other="Otra cosa", otherhint="Dile a Q qué hacer en su lugar",
    levelup="Elegir qué puede hacer Q", levelupnote="Q puede hacerlo cuando lo permitas.",
)
CHOICE["fr"] = dict(
    yes="Confirmer", yesnote="Q le fait maintenant, signé avec votre Prism ID. Vous pouvez l'annuler.",
    no="Annuler", nonote="Rien ne change.",
    other="Autre chose", otherhint="Dites à Q quoi faire à la place",
    levelup="Choisir ce que Q peut faire", levelupnote="Q peut le faire dès que vous l'autorisez.",
)
CHOICE["de"] = dict(
    yes="Bestätigen", yesnote="Q macht es jetzt, signiert mit deiner Prism ID. Du kannst es rückgängig machen.",
    no="Abbrechen", nonote="Nichts ändert sich.",
    other="Etwas anderes", otherhint="Sag Q, was es stattdessen tun soll",
    levelup="Festlegen, was Q darf", levelupnote="Q kann das, sobald du es erlaubst.",
)
CHOICE["pt"] = dict(
    yes="Confirmar", yesnote="O Q faz agora, assinado com seu Prism ID. Você pode desfazer.",
    no="Cancelar", nonote="Nada muda.",
    other="Outra coisa", otherhint="Diga ao Q o que fazer em vez disso",
    levelup="Escolher o que o Q pode fazer", levelupnote="O Q pode fazer isso quando você permitir.",
)
CHOICE["it"] = dict(
    yes="Conferma", yesnote="Q lo fa ora, firmato con il tuo Prism ID. Puoi annullarlo.",
    no="Annulla", nonote="Non cambia nulla.",
    other="Qualcos'altro", otherhint="Di' a Q cosa fare invece",
    levelup="Scegli cosa può fare Q", levelupnote="Q può farlo quando lo consenti.",
)
CHOICE["ru"] = dict(
    yes="Подтвердить", yesnote="Q сделает это сейчас, с подписью вашего Prism ID. Это можно отменить.",
    no="Отмена", nonote="Ничего не изменится.",
    other="Другое", otherhint="Скажите Q, что сделать вместо этого",
    levelup="Выбрать, что может Q", levelupnote="Q сможет это сделать, когда вы разрешите.",
)
CHOICE["zh"] = dict(
    yes="确认", yesnote="Q 现在就做，并用你的 Prism ID 签名。可以撤销。",
    no="取消", nonote="什么都不会改变。",
    other="其他", otherhint="告诉 Q 改做什么",
    levelup="选择 Q 可以做什么", levelupnote="你允许后，Q 就能做这件事。",
)
CHOICE["ja"] = dict(
    yes="確認", yesnote="Q が今すぐ行い、あなたの Prism ID で署名します。取り消せます。",
    no="キャンセル", nonote="何も変わりません。",
    other="その他", otherhint="代わりにしてほしいことを Q に伝える",
    levelup="Q にできることを選ぶ", levelupnote="許可すると Q がこれを行えます。",
)
CHOICE["ko"] = dict(
    yes="확인", yesnote="Q가 지금 하고 Prism ID로 서명합니다. 되돌릴 수 있습니다.",
    no="취소", nonote="아무것도 바뀌지 않습니다.",
    other="다른 것", otherhint="대신 할 일을 Q에게 알려 주세요",
    levelup="Q가 할 수 있는 일 선택", levelupnote="허용하면 Q가 이 일을 할 수 있습니다.",
)
CHOICE["hi"] = dict(
    yes="पुष्टि करें", yesnote="Q इसे अभी करेगा, आपकी Prism ID से हस्ताक्षरित। आप इसे पूर्ववत कर सकते हैं।",
    no="रद्द करें", nonote="कुछ नहीं बदलेगा।",
    other="कुछ और", otherhint="Q को बताएँ कि इसके बजाय क्या करना है",
    levelup="चुनें कि Q क्या कर सकता है", levelupnote="आपकी अनुमति के बाद Q यह कर सकता है।",
)
CHOICE["ar"] = dict(
    yes="تأكيد", yesnote="ينفّذه Q الآن، موقّعًا بمعرّف Prism ID الخاص بك. يمكنك التراجع عنه.",
    no="إلغاء", nonote="لن يتغير شيء.",
    other="شيء آخر", otherhint="أخبر Q بما يفعله بدلًا من ذلك",
    levelup="اختر ما يمكن لـ Q فعله", levelupnote="يستطيع Q فعل ذلك عندما تسمح به.",
)
CHOICE["tlh"] = dict(
    yes="lu'", yesnote="DaH Qu'vam ta' Q; Prism ID DaghItlhpu'. DachoHlaH.",
    no="Qo'", nonote="pagh choH.",
    other="latlh", otherhint="Q yIja': nuq ta'nIS",
    levelup="Q ta'laHbogh yIwIv", levelupnote="Dachaw'DI' Qu'vam ta'laH Q.",
)
CHOICE["haw"] = dict(
    yes="Hōʻoia", yesnote="Hana ʻo Q i kēia manawa, me kou Prism ID. Hiki iā ʻoe ke hoʻihoʻi.",
    no="Hoʻōki", nonote="ʻAʻohe mea e loli.",
    other="Kekahi mea ʻē aʻe", otherhint="E haʻi iā Q i ka mea e hana ai ma kahi o ia",
    levelup="E koho i ka mea hiki iā Q", levelupnote="Hiki iā Q ke hana ke ʻae ʻoe.",
)
CHOICE["uk"] = dict(
    yes="Підтвердити", yesnote="Q зробить це зараз, з підписом вашого Prism ID. Це можна скасувати.",
    no="Скасувати", nonote="Нічого не зміниться.",
    other="Інше", otherhint="Скажіть Q, що зробити натомість",
    levelup="Вибрати, що може Q", levelupnote="Q зможе це зробити, коли ви дозволите.",
)
CHOICE["ht"] = dict(
    yes="Konfime", yesnote="Q fè l kounye a, siyen ak Prism ID ou. Ou ka defèt li.",
    no="Anile", nonote="Anyen pa chanje.",
    other="Yon lòt bagay", otherhint="Di Q sa pou l fè pito",
    levelup="Chwazi sa Q ka fè", levelupnote="Q ka fè sa lè ou pèmèt li.",
)
CHOICE["id"] = dict(
    yes="Konfirmasi", yesnote="Q melakukannya sekarang, ditandatangani dengan Prism ID Anda. Bisa dibatalkan.",
    no="Batal", nonote="Tidak ada yang berubah.",
    other="Hal lain", otherhint="Beri tahu Q apa yang harus dilakukan",
    levelup="Pilih apa yang boleh dilakukan Q", levelupnote="Q bisa melakukannya setelah Anda izinkan.",
)
CHOICE["tr"] = dict(
    yes="Onayla", yesnote="Q bunu şimdi yapar, Prism ID'nizle imzalanır. Geri alabilirsiniz.",
    no="İptal", nonote="Hiçbir şey değişmez.",
    other="Başka bir şey", otherhint="Q'ya bunun yerine ne yapacağını söyleyin",
    levelup="Q'nun neler yapabileceğini seçin", levelupnote="İzin verdiğinizde Q bunu yapabilir.",
)
CHOICE["bn"] = dict(
    yes="নিশ্চিত করুন", yesnote="Q এখনই এটি করবে, আপনার Prism ID দিয়ে স্বাক্ষরিত। আপনি এটি ফিরিয়ে নিতে পারেন।",
    no="বাতিল", nonote="কিছুই বদলাবে না।",
    other="অন্য কিছু", otherhint="এর বদলে কী করতে হবে Q-কে বলুন",
    levelup="Q কী করতে পারে তা বেছে নিন", levelupnote="আপনি অনুমতি দিলে Q এটি করতে পারে।",
)
CHOICE["vi"] = dict(
    yes="Xác nhận", yesnote="Q làm ngay, ký bằng Prism ID của bạn. Bạn có thể hoàn tác.",
    no="Hủy", nonote="Không có gì thay đổi.",
    other="Việc khác", otherhint="Cho Q biết nên làm gì thay vào đó",
    levelup="Chọn những gì Q được làm", levelupnote="Q có thể làm việc này khi bạn cho phép.",
)
CHOICE["ur"] = dict(
    yes="تصدیق کریں", yesnote="Q ابھی یہ کرے گا، آپ کی Prism ID سے دستخط شدہ۔ آپ اسے واپس لے سکتے ہیں۔",
    no="منسوخ کریں", nonote="کچھ نہیں بدلے گا۔",
    other="کچھ اور", otherhint="Q کو بتائیں کہ اس کے بجائے کیا کرے",
    levelup="چنیں کہ Q کیا کر سکتا ہے", levelupnote="آپ کی اجازت کے بعد Q یہ کر سکتا ہے۔",
)
CHOICE["fa"] = dict(
    yes="تأیید", yesnote="Q همین حالا انجامش می‌دهد، با امضای Prism ID شما. می‌توانید برگردانید.",
    no="لغو", nonote="چیزی تغییر نمی‌کند.",
    other="چیز دیگری", otherhint="به Q بگویید به جایش چه کند",
    levelup="انتخاب کنید Q چه کاری می‌تواند بکند", levelupnote="وقتی اجازه دهید، Q می‌تواند این کار را بکند.",
)
CHOICE["th"] = dict(
    yes="ยืนยัน", yesnote="Q จะทำทันที โดยลงนามด้วย Prism ID ของคุณ ย้อนกลับได้",
    no="ยกเลิก", nonote="ไม่มีอะไรเปลี่ยน",
    other="อย่างอื่น", otherhint="บอก Q ว่าให้ทำอะไรแทน",
    levelup="เลือกสิ่งที่ Q ทำได้", levelupnote="Q ทำได้เมื่อคุณอนุญาต",
)
CHOICE["ta"] = dict(
    yes="உறுதிசெய்", yesnote="Q இப்போதே இதைச் செய்யும், உங்கள் Prism ID கையொப்பத்துடன். நீங்கள் இதைத் திரும்பப் பெறலாம்.",
    no="ரத்துசெய்", nonote="எதுவும் மாறாது.",
    other="வேறு ஏதாவது", otherhint="இதற்குப் பதிலாக என்ன செய்ய வேண்டும் என்று Q-விடம் சொல்லுங்கள்",
    levelup="Q என்ன செய்யலாம் என்பதைத் தேர்ந்தெடு", levelupnote="நீங்கள் அனுமதித்தால் Q இதைச் செய்யலாம்.",
)
CHOICE["te"] = dict(
    yes="నిర్ధారించండి", yesnote="Q ఇప్పుడే దీన్ని చేస్తుంది, మీ Prism IDతో సంతకం చేసి. మీరు దీన్ని రద్దు చేయవచ్చు.",
    no="రద్దు చేయండి", nonote="ఏదీ మారదు.",
    other="ఇంకేదైనా", otherhint="దీనికి బదులుగా ఏమి చేయాలో Qకి చెప్పండి",
    levelup="Q ఏమి చేయవచ్చో ఎంచుకోండి", levelupnote="మీరు అనుమతిస్తే Q దీన్ని చేయగలదు.",
)
CHOICE["mr"] = dict(
    yes="पुष्टी करा", yesnote="Q हे आत्ताच करेल, तुमच्या Prism ID ने स्वाक्षरी करून. तुम्ही ते पूर्ववत करू शकता.",
    no="रद्द करा", nonote="काहीही बदलणार नाही.",
    other="दुसरे काही", otherhint="त्याऐवजी काय करायचे ते Q ला सांगा",
    levelup="Q काय करू शकतो ते निवडा", levelupnote="तुम्ही परवानगी दिल्यावर Q हे करू शकतो.",
)
CHOICE["fil"] = dict(
    yes="Kumpirmahin", yesnote="Gagawin ito ni Q ngayon, pirmado ng iyong Prism ID. Maaari mo itong bawiin.",
    no="Kanselahin", nonote="Walang magbabago.",
    other="Iba pa", otherhint="Sabihin kay Q kung ano ang gagawin sa halip",
    levelup="Piliin ang puwedeng gawin ni Q", levelupnote="Magagawa ito ni Q kapag pinayagan mo.",
)
CHOICE["pl"] = dict(
    yes="Potwierdź", yesnote="Q zrobi to teraz, z podpisem Twojego Prism ID. Możesz to cofnąć.",
    no="Anuluj", nonote="Nic się nie zmieni.",
    other="Coś innego", otherhint="Powiedz Q, co zrobić zamiast tego",
    levelup="Wybierz, co może Q", levelupnote="Q może to zrobić, gdy na to pozwolisz.",
)
CHOICE["nl"] = dict(
    yes="Bevestigen", yesnote="Q doet het nu, ondertekend met je Prism ID. Je kunt het ongedaan maken.",
    no="Annuleren", nonote="Er verandert niets.",
    other="Iets anders", otherhint="Zeg Q wat het in plaats daarvan moet doen",
    levelup="Kies wat Q mag doen", levelupnote="Q kan dit zodra je het toestaat.",
)
CHOICE["sv"] = dict(
    yes="Bekräfta", yesnote="Q gör det nu, signerat med ditt Prism ID. Du kan ångra det.",
    no="Avbryt", nonote="Inget ändras.",
    other="Något annat", otherhint="Säg till Q vad den ska göra i stället",
    levelup="Välj vad Q får göra", levelupnote="Q kan göra detta när du tillåter det.",
)
CHOICE["el"] = dict(
    yes="Επιβεβαίωση", yesnote="Το Q το κάνει τώρα, υπογεγραμμένο με το Prism ID σας. Μπορείτε να το αναιρέσετε.",
    no="Ακύρωση", nonote="Τίποτα δεν αλλάζει.",
    other="Κάτι άλλο", otherhint="Πείτε στο Q τι να κάνει αντί γι' αυτό",
    levelup="Επιλέξτε τι μπορεί να κάνει το Q", levelupnote="Το Q μπορεί να το κάνει όταν το επιτρέψετε.",
)
CHOICE["cs"] = dict(
    yes="Potvrdit", yesnote="Q to udělá hned, podepsané vaším Prism ID. Můžete to vrátit.",
    no="Zrušit", nonote="Nic se nezmění.",
    other="Něco jiného", otherhint="Řekněte Q, co má udělat místo toho",
    levelup="Vybrat, co smí Q dělat", levelupnote="Q to může udělat, jakmile to povolíte.",
)
CHOICE["ro"] = dict(
    yes="Confirmă", yesnote="Q o face acum, semnat cu Prism ID-ul tău. Poți anula.",
    no="Anulează", nonote="Nu se schimbă nimic.",
    other="Altceva", otherhint="Spune-i lui Q ce să facă în schimb",
    levelup="Alege ce poate face Q", levelupnote="Q poate face asta după ce permiți.",
)
CHOICE["hu"] = dict(
    yes="Megerősítés", yesnote="Q most megteszi, a Prism ID-ddel aláírva. Visszavonhatod.",
    no="Mégse", nonote="Semmi sem változik.",
    other="Valami más", otherhint="Mondd meg Q-nak, mit tegyen helyette",
    levelup="Válaszd ki, mit tehet Q", levelupnote="Q megteheti, ha engedélyezed.",
)
CHOICE["sw"] = dict(
    yes="Thibitisha", yesnote="Q itafanya sasa, imesainiwa kwa Prism ID yako. Unaweza kutendua.",
    no="Ghairi", nonote="Hakuna kinachobadilika.",
    other="Kitu kingine", otherhint="Iambie Q ifanye nini badala yake",
    levelup="Chagua Q inaweza kufanya nini", levelupnote="Q inaweza kufanya hivi ukiruhusu.",
)
CHOICE["ha"] = dict(
    yes="Tabbatar", yesnote="Q za ta yi yanzu, da sa hannun Prism ID ɗinka. Za ka iya sokewa.",
    no="Soke", nonote="Babu abin da zai canza.",
    other="Wani abu dabam", otherhint="Faɗa wa Q abin da zai yi maimakon haka",
    levelup="Zaɓi abin da Q zai iya yi", levelupnote="Q zai iya yin haka idan ka yarda.",
)
CHOICE["am"] = dict(
    yes="አረጋግጥ", yesnote="Q አሁኑኑ ያደርገዋል፣ በPrism ID ዎ ተፈርሞ። መቀልበስ ይችላሉ።",
    no="ሰርዝ", nonote="ምንም አይለወጥም።",
    other="ሌላ ነገር", otherhint="በምትኩ ምን እንደሚያደርግ ለQ ይንገሩት",
    levelup="Q ምን ማድረግ እንደሚችል ይምረጡ", levelupnote="ሲፈቅዱ Q ይህን ማድረግ ይችላል።",
)
CHOICE["he"] = dict(
    yes="אישור", yesnote="Q עושה את זה עכשיו, חתום ב-Prism ID שלך. אפשר לבטל.",
    no="ביטול", nonote="שום דבר לא משתנה.",
    other="משהו אחר", otherhint="אמרו ל-Q מה לעשות במקום",
    levelup="בחירת מה Q רשאי לעשות", levelupnote="Q יוכל לעשות זאת כשתאשרו.",
)
CHOICE["zh-Hant"] = dict(
    yes="確認", yesnote="Q 現在就做，並以你的 Prism ID 簽署。可以復原。",
    no="取消", nonote="什麼都不會改變。",
    other="其他", otherhint="告訴 Q 改做什麼",
    levelup="選擇 Q 可以做什麼", levelupnote="你允許後，Q 就能做這件事。",
)

CODE = "sv"
DECISIVE = False
SCRIPT = []
# Swedish shares ä and ö with German: its own words and å decide it.
WORDS = ["å", "vad är", "vad ", "förklara", "skapa", "ta bort", "valv", "mina ", "mina valv", "den här", "det här", "här ", "sidan", "modellen",
         "kör ", "kör den", "nytt", "finns", "berätta"]
INTENT = {
    "delete": ["ta bort", "radera"],
    "vault": ["valv", "lagring"],
    "this": ["den här", "det här", "detta", "denna"],
    "new": ["skapa", "nytt", "nya "],
    "mine": ["mina valv", "mitt valv", "vad har jag"],
    "run": ["kör ", "kör den", "testa den"],
    "explain": ["förklara", "vad är", "berätta"],
}
T = dict(
    lp=["inget för din räkning ännu", "bara läsa och förklara", "förbereda ändringar som du bekräftar", "agera själva inom de gränser du sätter"],
    lpy=["inget för din räkning ännu", "bara läsa och förklara", "förbereda ändringar som du bekräftar", "agera själv inom de gränser du sätter"],
    need={2: "förbereda ändringar", 3: "förbereda ändringar", 4: "agera själv", 5: "läsa dina egna saker", "more": "mer"},
    explain={
        0: "**HoloHub** är där du hittar, använder och delar öppna AI-modeller, lagring och beräkning.\n\n- **Modeller:** öppna modeller, var och en kontrollerad på den här enheten när du hämtar den\n- **Lagring:** valv som förvarar dina filer hos vilken leverantör du vill\n- **Beräkning:** kör en modell och betala per användning, inom den gräns du sätter\n\nÖppna någon av dem och fråga mig om den.",
        1: "Det här är listan över **öppna modeller**. Varje rad är en modell: dess namn, vem som gjorde den, vad den gör och hur ofta den laddas ned.\n\nSkriv i sökfältet för att begränsa listan, eller öppna en modell och be mig förklara den.",
        2: "**{0}** är en modell från {1} för {2}.\n\n- **Storlek:** {4}\n- **Licens:** {3}\n- **Nedladdningar:** {5}\n\nVarje fil av den som du hämtar kontrolleras mot sitt fingeravtryck på den här enheten innan den används. Be mig köra den, så gör jag det, inom den gräns du sätter.",
        3: "Det här är **Lagring**: valv som förvarar dina filer hos vilken leverantör du vill.\n\nVarje fil kontrolleras på den här enheten när den läses tillbaka. Be mig skapa ett nytt valv åt dig.",
        4: "**{0}** är ett valv som ägs av {1}.\n\nDet innehåller {4}. Varje fil i det kontrolleras på den här enheten när den läses.",
        5: "Det här är **Beräkning**: kör en modell på en maskin du väljer och betala per användning, inom den gräns du sätter.\n\nÖppna en modell och be mig köra den.",
        6: "**HoloHub** är där du hittar, använder och delar öppna AI-modeller, lagring och beräkning. Fråga mig om vilken sida som helst.",
        7: "Du är på **Hologram**, din egen dator i den här webbläsaren. Jag är Q, samma Q som på holohub.io: fråga mig vad något är, eller vad du kan göra här.",
    },
    say={
        (0, 0): "Jag är **Q**. Jag vet vad som finns på den här sidan och vad som är ditt på den här enheten.\n\n- **Förklara:** fråga vad något här är\n- **Skapa:** be mig ställa i ordning ett nytt valv\n- **Kör:** be mig köra en modell, inom den gräns du sätter\n\nFråga med dina egna ord.",
        (2, 1): "Här är ett utkast till ett nytt valv med namnet **<NAME>**.\n\nDet är privat för dig och innehåller inga filer än. Inget skapas förrän du bekräftar.",
        (2, 2): "Klart. Ditt valv **<NAME>** är skapat och signerat med ditt Prism ID på den här enheten.\n\nDu kan ångra det nedan, eller senare från dina ändringar.",
        (3, 1): "Att köra **{0}** en gång kostar **<AMOUNT>**. Bekräfta så godkänner jag det.",
        (3, 2): "Godkänt: en körning av **{0}** för **<AMOUNT>**. Du har **<AFTER>** kvar i dag att spendera utan att bli tillfrågad.\n\nDin plånbok betalar säljaren nu, också inom sina egna gränser, och frågar dig först om betalningen är högre än vad du låter gå utan att fråga.",
        (3, 5): "Att köra **{0}** kostar **<AMOUNT>**, mer än de **<LEFT>** du har kvar i dag att spendera utan att bli tillfrågad.\n\nBekräfta för att godkänna det en gång, eller höj din gräns.",
        (4, 1): "Ta bort valvet **{0}**?\n\nJag behåller dess tidigare version, så du kan ångra det. Inget tas bort förrän du bekräftar.",
        (4, 2): "**{0}** är borttaget. Dess tidigare version finns kvar, så du kan ångra det från dina ändringar.",
        (5, 0): "**Dina valv:** {8}.",
    },
    wrong={3: "Öppna en modell eller Beräkning först, och be mig sedan köra den.", 4: "Öppna valvet du vill ta bort först, och fråga mig sedan igen."},
    sign_in="Det kräver ditt **Prism ID**. Logga in på den här enheten först: din nyckel lämnar den aldrig.",
    invalid="Q kunde inte läsa den begäran.",
    draft="Här är ett utkast. Inget ändras förrän du bekräftar.",
    done="Klart. Det är signerat med ditt Prism ID och finns bland dina ändringar.",
    title={0: "Kom igång", 1: "Fråga om sidan", 2: "Nytt valv", 3: "Köra en modell", 4: "Ta bort ett valv", 5: "Dina valv"},
    steps={0: "Läste den här sidan", 1: "Läste den här sidan, förberedde en ändring", 2: "Kontrollerade din nivå, signerade med ditt Prism ID", 3: "Letade efter ditt Prism ID",
           4: "Kontrollerade vad du låter mig göra", 5: "Kontrollerade din gräns", 6: "Läste den här sidan", 7: "Kunde inte läsa begäran"},
    agent=("Det kan jag inte göra åt en agent. Agenter får: **", "**. Det här kräver: **", "**.\n\nBara personen kan ändra vad agenter får göra, signerat med sitt Prism ID."),
    you=("Det kan jag inte göra än. Du låter mig: **", "**. Det här kräver: **", "**.\n\nDu kan ändra det med nivån under meddelanderutan, signerat med ditt Prism ID."),
)
UI = dict(
    machine="Maskinöversättning, ännu inte granskad.", none="inga än",
    placeholder="Hur kan jag hjälpa till med den här sidan?", reply="Svara", levels=["Av", "Läsa", "Skriva", "Agera"], notsigned="Inte inloggad",
    left=" kvar i dag", empty="Hur kan jag hjälpa till?", emptytext="Jag vet vad som finns på den här sidan och vad som är ditt på den här enheten. Fråga, eller be mig göra något.",
    private="Privat på den här enheten", voice="Prata med Q", newchat="Ny chatt", changes="Dina ändringar", close="Stäng", send="Skicka", ask="Fråga Q",
    whatmay="Vad Q får göra",
    listening="Lyssnar", heard="Tänker", speaking="Pratar", voiceend="Avsluta", voicehint="Prata naturligt. Avbryt mig när du vill.",
    voiceloading="Gör min röst redo", voicelocal="Jag lyssnar och pratar på den här enheten. Inget du säger lämnar den.",
    voiceinstall="Min röst körs på den här enheten. Den behöver en engångsnedladdning på **{0} MB**, kontrollerad bit för bit, och fungerar sedan offline.",
    voiceinstallyes="Hämta röst", voicenotnow="Inte nu", voicetype="Skriv i stället",
    novoice="Min röst kunde inte öppnas på den här enheten, och jag skickar aldrig din röst någonstans. Skriv i stället.",
    voicetyped="Jag kan inte höra det här språket på den här enheten än. Skriv nedan, så läser jag upp mina svar.",
    voiceshown="Den här enheten har ingen röst för det här språket, så mitt svar visas i stället för att läsas upp.",
    levelsay=["Q svarar inget om dina saker.", "Q läser och förklarar. Inget ändras.", "Q förbereder ändringar. Du bekräftar var och en.",
              "Q agerar själv inom dina gränser. Innan något tas bort frågar Q dig alltid."],
    chips={0: ["Vad är HoloHub?"], 1: ["Förklara den här sidan"], 2: ["Förklara den här modellen", "Kör den"], 3: ["Skapa ett nytt valv", "Vad finns i mina valv?"],
           4: ["Förklara det här valvet", "Ta bort det här valvet"]},
)

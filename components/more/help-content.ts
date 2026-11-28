export type HelpSection = { title: string; text?: string; steps?: string[] };
export type HelpDocument = { id: string; title: string; summary: string; tag: string; href?: string; linkLabel?: string; sections: HelpSection[] };

export const guides: HelpDocument[] = [
  { id: "sessions", title: "Stații și sesiuni", summary: "Pornește o sesiune, urmărește timpul și gestionează stațiile.", tag: "Ghid de lucru", href: "/sessions", linkLabel: "Deschide Sesiuni", sections: [
    { title: "Începe de la o stație disponibilă", steps: ["Deschide Sesiuni și verifică disponibilitatea stației PC sau consolei.", "Apasă «Începe o sesiune», selectează clientul și completează opțiunile din formular.", "Verifică stația, clientul și durata înainte de confirmare."] },
    { title: "Urmărește timpul", text: "Pe cardul stației vezi clientul, ora de început, ora de sfârșit și timpul rămas. Acasă găsești și o vedere de ansamblu a sesiunilor active. Lista Clienți afișează timpul rămas atunci când clientul are o sesiune." },
    { title: "Gestionează sesiunea", text: "Deschide gestionarea sesiunii pentru opțiunile disponibile. Verifică durata și costul înainte să adaugi timp. Încheie o sesiune doar după ce te-ai asigurat că ai selectat clientul și stația corectă." },
    { title: "Seri de film", text: "Cardul ORA Cinema din Sesiuni permite programarea unei seri de film. Verifică detaliile evenimentului înainte de confirmare." },
  ] },
  { id: "clients", title: "Clienți și ORA Points", summary: "Găsește un client, consultă istoricul și gestionează timpul și punctele.", tag: "Ghid de lucru", href: "/clients", linkLabel: "Deschide Clienți", sections: [
    { title: "Găsește sau adaugă un client", steps: ["Caută după nume sau număr de telefon în Clienți.", "Verifică dacă persoana există deja înainte de a crea un cont nou.", "Pentru un client nou, completează numele și numărul de telefon în formularul «Client nou»."] },
    { title: "Profilul clientului", text: "Deschide profilul pentru ORA Points, data înregistrării, ultima vizită și istoricul sesiunilor. Secțiunea Informații conține datele clientului." },
    { title: "Timp disponibil și puncte", text: "Acțiunile rapide permit adăugarea de timp și ajustarea ORA Points. Verifică suma, durata și clientul în confirmare. Timp disponibil, Lista de prețuri și Istoric ajustări oferă context înainte de o modificare." },
    { title: "Statutul contului", text: "Statutul contului și existența unei sesiuni sunt informații diferite. Un client cu statut Activ poate să nu aibă o sesiune pornită. Folosește blocarea unui cont numai conform instrucțiunilor administratorului ORA." },
  ] },
  { id: "content", title: "Postări și evenimente", summary: "Pregătește noutăți, salvează ciorne și programează publicarea.", tag: "Ghid de lucru", href: "/content", linkLabel: "Deschide Conținut", sections: [
    { title: "Creează o postare", steps: ["Apasă «Postare nouă» și completează titlul, categoria și conținutul.", "Adaugă până la 6 imagini JPG, PNG sau WebP, de maximum 8 MB fiecare. Prima imagine este coperta.", "Alege între ciornă, publicare imediată și programare pentru o dată viitoare."] },
    { title: "Revizuiește înainte de publicare", text: "Verifică textul, imaginile, prețurile și datele evenimentelor. O ciornă îți permite să continui mai târziu, fără să publici anunțul." },
    { title: "Editează sau retrage", text: "Apasă oriunde pe cardul unei postări pentru a deschide editorul. Comutatorul de publicare și arhivarea au acțiuni separate. Arhivarea retrage postarea din feedul public și păstrează datele ei." },
  ] },
  { id: "statistics", title: "Înțelege statisticile", summary: "Compară perioadele și citește corect veniturile și activitatea.", tag: "Ghid de lucru", href: "/statistics", linkLabel: "Deschide Statistici", sections: [
    { title: "Alege perioada", text: "Folosește Astăzi, 7 zile, 30 zile sau un interval personalizat de maximum 366 de zile. Graficele folosesc ora locală Europe/Chișinău." },
    { title: "Venit calculat și încasări", text: "Venitul calculat se bazează pe tarifele salvate pentru sesiuni și nu este același lucru cu banii efectiv încasați. Încasările înregistrate sunt prezentate separat în explicațiile paginii. Verifică ambele valori înainte de raportare." },
    { title: "Citește graficele", text: "Comută graficul principal între MDL și ore jucate. «Vezi valorile» oferă datele în tabel. Celelalte grafice arată distribuția pe tipuri de stații, orele de vârf și duratele sesiunilor." },
    { title: "Exportă și interpretează", text: "Butonul de descărcare exportă un CSV pentru perioada selectată. Gradul de ocupare este raportat la capacitatea calendaristică de 24 de ore a stațiilor activate; nu reprezintă încă un program de lucru configurat." },
  ] },
];

export const referenceDocuments: HelpDocument[] = [
  { id: "about", title: "Despre ORA Control Panel", summary: "Scopul aplicației și rolul ei în activitatea echipei.", tag: "Despre aplicație", sections: [
    { title: "Un spațiu de lucru pentru echipa ORA", text: "ORA Control Panel este panoul intern pentru organizarea activității unui spațiu de gaming și a serilor de film. Reunește stațiile, sesiunile, clienții, comunicarea și statisticile într-un singur loc." },
    { title: "Cum se leagă secțiunile", text: "Acasă oferă imaginea de ansamblu. Sesiuni se ocupă de activitatea stațiilor. Clienți păstrează profilurile și istoricul. Conținut pregătește comunicarea către comunitate. Statistici ajută echipa să înțeleagă activitatea." },
    { title: "Contul de angajat", text: "Accesul este destinat membrilor aprobați ai echipei. Contul de angajat este separat de accesul clientului în aplicația mobilă ORA. Pentru întrebări despre acces sau responsabilități, discută cu administratorul." },
  ] },
  { id: "terms", title: "Termeni de utilizare", summary: "Reguli pentru folosirea internă a panoului de către echipă.", tag: "Utilizare internă", sections: [
    { title: "Acces personal", text: "Folosește propriul cont de angajat pentru activitățile ORA. Nu transmite altor persoane parola sau codurile de acces și deconectează-te de pe dispozitivele partajate când ai terminat lucrul." },
    { title: "Modificări responsabile", text: "Verifică identitatea clientului înainte de a modifica timpul, punctele sau datele contului. Confirmă numai operațiunile care corespund activității reale și instrucțiunilor echipei." },
    { title: "Conținut și comunicare", text: "Publică doar materiale pentru care echipa are drept de utilizare. Verifică informațiile despre promoții, prețuri și evenimente înainte de publicare și evită expunerea datelor personale ale clienților." },
    { title: "Limitele acestei secțiuni", text: "Acestea sunt indicații de utilizare internă a aplicației. Condițiile comerciale pentru clienți, plățile, anulările și regulile spațiului sunt comunicate separat de ORA." },
  ] },
  { id: "privacy", title: "Date și confidențialitate", summary: "Ce informații întâlnești în aplicație și cum le folosești responsabil.", tag: "Ghid pentru echipă", sections: [
    { title: "Informații din panou", text: "În funcție de profil și de activitate, aplicația afișează date precum numele, telefonul, fotografia clientului, istoricul sesiunilor, timpul disponibil și ORA Points. Contul angajatului include și informațiile sale de acces și profil." },
    { title: "Folosește datele pentru activitatea ORA", text: "Consultă informațiile necesare pentru a ajuta clientul și pentru a gestiona serviciile. Evită copierea sau distribuirea datelor în afara canalelor aprobate de ORA. Verifică ce conține un export înainte să îl distribui." },
    { title: "Preferințe și sesiune", text: "Aplicația păstrează în browser preferința pentru modul de zi sau de noapte și informațiile necesare sesiunii de autentificare. Pe un dispozitiv partajat, folosește deconectarea la finalul lucrului." },
    { title: "Întrebări și solicitări", text: "Pentru o solicitare privind datele personale sau pentru un posibil acces neautorizat, contactează administratorul ORA. Această secțiune explică utilizarea internă; nu stabilește perioade de păstrare sau proceduri legale de ștergere." },
  ] },
];

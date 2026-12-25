import type { DiaryDay, DocumentRecord, SavedNote } from "./schemas";

export const SEED_DOCUMENTS: DocumentRecord[] = [
  /* 1. Abhijnanashakuntalam — Sanskrit Play (Demo: Call the Forgetful Character) */
  {
    id: "shakuntalam",
    title: "Abhijnanashakuntalam",
    author: "Kalidasa",
    sourceLanguage: "sa-IN",
    contentType: "sanskrit_classic",
    shelfLabel: "Sanskrit Play",
    coverArtKey: "shakuntalaRing",
    subtitle: "Act IV · The Ring of Remembrance",
    dateLabel: "Act IV · 4 scenes",
    createdAt: "2026-12-15T08:00:00Z",
    bookmarked: true,
    chapters: [
      {
        id: "shak-act4",
        index: 1,
        title: "Durvasa’s Curse & the Signet Ring",
        characterName: "King Dushyanta",
        characterRole: "Forgetful Monarch · Hastinapura",
        characterAvatarKey: "dushyantaAvatar",
        keyterms: ["Dushyanta", "Shakuntala", "Durvasa", "Kanva", "Anasuya", "Priyamvada", "Hastinapura", "Kalidasa"],
        originalText: `विचिन्तयन्ती यमनन्यमानसा तपोधनं वेत्सि न मामुपस्थितम् ।
स्मरिष्यति त्वां न स बोधितोऽपि सन् कथं प्रमत्तः प्रथमं कृतामिव ॥

अनसूया — सखि, दुर्वासाः शापं दत्त्वा गतः। किन्तु अङ्गुलीयकदर्शनात् शापः निवर्तिष्यते इति अस्य अवसानम्।
प्रियंवदा — हन्त! तस्य राजर्षेः नामाङ्कितम् इदम् अङ्गुलीयकं शकुन्तलायाः हस्ते अस्ति।`,
        transliteration: `vicintayantī yam ananyamānasā tapodhanaṁ vetsi na mām upasthitam |
smariṣyati tvāṁ na sa bodhito 'pi san kathaṁ pramattaḥ prathamaṁ kṛtām iva ||

Anasūyā — sakhi, durvāsāḥ śāpaṁ dattvā gataḥ. kintu aṅgulīyakadarśanāt śāpaḥ nivartiṣyate iti asya avasānam.
Priyaṁvadā — hanta! tasya rājarṣeḥ nāmāṅkitam idam aṅgulīyakaṁ śakuntalāyāḥ haste asti.`,
        translations: {
          "en-IN": {
            formal: `“He of whom you think with single-minded devotion, failing to notice me—a sage rich in austerity—standing before you: even when reminded, he shall not remember you, just as a careless man forgets his own earlier words.”\n\nAnasuya whispers that Durvasa has departed after uttering this curse, yet relented upon her plea: the spell will dissolve the moment the king beholds a token of recognition. Priyamvada takes comfort, noting that King Dushyanta’s inscribed signet ring rests safely on Shakuntala’s hand.`,
            conversational: `“You’re so lost dreaming about him that you didn’t even see a sage standing at your door! Fine—even if someone reminds him, he’ll draw a complete blank on you.”\n\nAnasuya catches her breath: Durvasa stormed off, though he did leave one loophole—show the king a keepsake and his memory snaps back. Priyamvada points to Shakuntala’s finger: good thing Dushyanta left his engraved signet ring!`,
            transliteration: `vicintayantī yam ananyamānasā tapodhanaṁ vetsi na mām upasthitam...`,
          },
          "hi-IN": {
            formal: `“तुम अनन्य मन से जिनका चिन्तन कर रही हो, उनके ध्यान में तुम द्वार पर उपस्थित मुझ तपोधन को नहीं पहचान सकीं। वे याद दिलाए जाने पर भी तुम्हें उसी प्रकार नहीं पहचानेंगे, जैसे प्रमादी व्यक्ति अपनी पूर्व-कही बातों को भूल जाता है।”\n\nअनसूया कहती हैं कि दुर्वासा शाप देकर चले गए, पर अभिज्ञान (अँगूठी) दिखाने पर शाप समाप्त हो जाएगा। प्रियंवदा को संतोष होता है कि राजर्षि दुष्यन्त के नाम से अंकित मुद्रिका शकुन्तला के हाथ में है।`,
            conversational: `“जिसके ख्यालों में खोई तुमने दरवाज़े पर खड़े मुझ ऋषि को देखा तक नहीं, अब वह याद दिलाने पर भी तुम्हें नहीं पहचानेगा।”\n\nअनसूया बोली कि शुक्र है, मुनि ने रास्ता छोड़ दिया—कोई निशानी दिखते ही राजा को सब याद आ जाएगा। प्रियंवदा बोली कि दुष्यन्त की नाम वाली अँगूठी शकुन्तला के पास है!`,
            transliteration: `tum ananya man se jinkā cintan kar rahī ho...`,
          },
          "ta-IN": {
            formal: `“ஒருமுகப்பட்ட மனதுடன் நீ யாரை நினைத்துக் கொண்டிருக்கிறாயோ, அதனால் வாசலில் நிற்கும் என்னை கவனிக்கத் தவறினாய். நினைவூட்டப்பட்டாலும் அவன் உன்னை நினைவில் கொள்ள மாட்டான்.”\n\nஆனால் ஒரு அடையாள மோதிரத்தைக் காட்டினால் சாபம் நீங்கும் என்று துர்வாசர் அருளியதாக அனசூயா கூறுகிறாள்.`,
            conversational: `“அவன் நினைவிலேயே மூழ்கிக் கிடந்து வாசலில் நிற்கும் என்னைப் பார்க்காமல் விட்டுவிட்டாய்; இனி நினைவூட்டினாலும் அவனுக்கு உன்னை ஞாபகம் வராது!”\n\nஅடையாள மோதிரத்தைக் காட்டினால் நினைவு திரும்பும் என அனசூயாவும் பிரியம்வதாவும் ஆறுதல் அடைகிறார்கள்.`,
          },
          "bn-IN": {
            formal: `“অনন্য মনে তুমি যাঁর কথা চিন্তা করছ, তাঁর ধ্যানে দ্বারে উপস্থিত তপোধন আমাকেও তুমি দেখলে না। স্মরণ করিয়ে দিলেও তিনি তোমাকে চিনতে পারবেন না।” অনসূয়া জানান, অভিজ্ঞান আংটি দর্শনেই শাপ মুক্ত হবে।`,
            conversational: `“যাঁর চিন্তায় মগ্ন হয়ে দরজায় দাঁড়ানো আমাকেই দেখলে না, মনে করালেও সে আর তোমায় চিনবে না!” তবে রাজার নামাঙ্কিত আংটি দেখালেই স্মৃতি ফিরবে বলে প্রিয়ংবদা আশ্বস্ত হয়।`,
          },
          "mr-IN": {
            formal: `“अनन्य मनाने ज्याचे चिंतन तू करत आहेस, त्या नादात दाराशी उभ्या असलेल्या मज तपस्व्याची तुला जाणीव राहिली नाही. स्मरण करून दिले तरी तो तुला ओळखणार नाही.” परंतु राजाची नाममुद्रा असलेली अंगठी दाखवल्यास शाप निवारण होईल, असे अनसूया सांगते.`,
            conversational: `“ज्याच्या विचारांत हरवून दारातल्या मलाही पाहिलं नाहीस, त्याला आठवण करून दिली तरी तो तुला विसरून जाईल!” पण दुष्यंताची अंगठी शकुंतलेकडे असल्याने सख्या निश्चिंत होतात.`,
          },
        },
        glossary: [
          {
            word: "विचिन्तयन्ती",
            transliteration: "vicintayantī",
            sandhiSplit: "वि + चिन्त् + शतृ + ङीप्",
            rootMeaning: "Deeply meditating / lost in thought (feminine singular)",
            contextNote: "Highlights Shakuntala’s total emotional absorption in Dushyanta, setting up the dramatic irony.",
          },
          {
            word: "अनन्यमानसा",
            transliteration: "ananyamānasā",
            sandhiSplit: "अन् + अन्य + मानस + टाप्",
            rootMeaning: "With a mind turned toward no other",
            contextNote: "Bahuvrihi compound underscoring unwavering single-pointed devotion.",
          },
          {
            word: "तपोधनम्",
            transliteration: "tapodhanam",
            sandhiSplit: "तपः + धनम्",
            rootMeaning: "One whose wealth is austerity",
            contextNote: "Durvasa’s self-description, contrasting spiritual power with worldly royal wealth.",
          },
          {
            word: "बोधितोऽपि",
            transliteration: "bodhito 'pi",
            sandhiSplit: "बोधितः + अपि",
            rootMeaning: "Even when reminded / awakened",
            contextNote: "Visarga sandhi turning -aḥ + a- into -o '. Foretells Act V’s painful courtroom scene.",
          },
          {
            word: "अङ्गुलीयकदर्शनात्",
            transliteration: "aṅgulīyakadarśanāt",
            sandhiSplit: "अङ्गुलीयक + दर्शनात्",
            rootMeaning: "Upon seeing the signet ring",
            contextNote: "Ablative of cause — the pivotal hinge of the play’s title, Abhijnana (recognition).",
          },
        ],
        keyFacts: [
          {
            id: "f1",
            statement: "Sage Durvasa cursed Shakuntala because she was lost in thought about Dushyanta and failed to greet him at the hermitage.",
            muddledVersion: "Durvasa blessed her with eternal memory because she served him mangoes right on time.",
          },
          {
            id: "f2",
            statement: "The curse could only be lifted when King Dushyanta saw a token of recognition—his inscribed signet ring.",
            muddledVersion: "The curse could only be broken by singing three hymns at the palace gate.",
          },
          {
            id: "f3",
            statement: "Anasuya and Priyamvada chose not to tell Shakuntala about the curse immediately to spare her sorrow before her departure.",
            muddledVersion: "Shakuntala threw the ring away herself inside the royal courtroom in Hastinapura.",
          },
        ],
        journeyNode: {
          locationName: "Kanva’s Hermitage",
          coreIdea: "A token of recognition binds love to memory",
          stampIcon: "ring",
          connectsTo: "Court of Hastinapura",
          summaryBullets: [
            "Durvasa curses Shakuntala for failing to notice his arrival.",
            "Anasuya pleads for mercy; the signet ring becomes the sole cure.",
            "Dramatic irony builds as Shakuntala departs unaware of the spell.",
          ],
          keyQuote: "“Upon beholding the token of recognition, the curse shall dissolve.”",
          status: "unlocked",
        },
        comicPanels: [
          {
            panelIndex: 0,
            artKey: "comicShak1",
            imageUrl: "svg:comicShak1",
            visualPrompt: "Editorial storybook gouache illustration, warm cream and forest teal palette, young hermitage woman sitting beneath flowering trees gazing dreamily at the horizon, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "At the quiet edge of Kanva’s hermitage, twilight settles over blooming creepers.",
                bubbles: [{ speaker: "Shakuntala", text: "Has the king truly returned to Hastinapura already?", position: "tl" }],
              },
              "hi-IN": {
                caption: "कण्व ऋषि के शांत आश्रम में संध्या की छाया लताओं पर उतरती है।",
                bubbles: [{ speaker: "शकुन्तला", text: "क्या महाराज दुष्यन्त सचमुच हस्तिनापुर लौट गए?", position: "tl" }],
              },
              "ta-IN": {
                caption: "கண்வ முனிவரின் அமைதியான ஆசிரமத்தில் மாலை நிழல்கள் படர்கின்றன.",
                bubbles: [{ speaker: "சகுந்தலை", text: "மன்னர் உண்மையிலேயே ஹஸ்தினாபுரத்திற்குத் திரும்பிவிட்டாரா?", position: "tl" }],
              },
            },
          },
          {
            panelIndex: 1,
            artKey: "comicShak2",
            imageUrl: "svg:comicShak2",
            visualPrompt: "Editorial storybook gouache illustration, fiery bearded ascetic sage standing at a bamboo hermitage gate with raised hand and glowing terracotta sky behind him, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "Unheard at the gate stands Sage Durvasa—renowned for swift wrath.",
                bubbles: [{ speaker: "Durvasa", text: "Even when reminded, he shall forget you entirely!", position: "tr" }],
              },
              "hi-IN": {
                caption: "द्वार पर क्रोधी ऋषि दुर्वासा खड़े थे, जिन्हें किसी ने नहीं सुना।",
                bubbles: [{ speaker: "दुर्वासा", text: "याद दिलाने पर भी वह तुम्हें पूरी तरह भूल जाएगा!", position: "tr" }],
              },
              "ta-IN": {
                caption: "வாசலில் கோபம் மிகுந்த துர்வாச முனிவர் நின்றிருந்தார்.",
                bubbles: [{ speaker: "துர்வாசர்", text: "நினைவூட்டப்பட்டாலும் அவன் உன்னை முழுமையாக மறந்துவிடுவான்!", position: "tr" }],
              },
            },
          },
          {
            panelIndex: 2,
            artKey: "comicShak3",
            imageUrl: "svg:comicShak3",
            visualPrompt: "Editorial storybook gouache illustration, two friends in soft saffron and cream attire clasping hands urgently beside a forest path, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "Anasuya races after the departing sage and begs for a way to break the spell.",
                bubbles: [
                  { speaker: "Anasuya", text: "Mercy, Master! It was her first offense.", position: "bl" },
                  { speaker: "Durvasa", text: "A ring of recognition alone will end it.", position: "tr" },
                ],
              },
              "hi-IN": {
                caption: "अनसूया दौड़कर मुनि से शाप का उपाय पूछती हैं।",
                bubbles: [
                  { speaker: "अनसूया", text: "क्षमा करें मुनिवर! यह उनका पहला अपराध है।", position: "bl" },
                  { speaker: "दुर्वासा", text: "केवल पहचान की अँगूठी ही शाप तोड़ेगी।", position: "tr" },
                ],
              },
              "ta-IN": {
                caption: "அனசூயா ஓடிச் சென்று சாப விமோசனம் கேட்கிறாள்.",
                bubbles: [
                  { speaker: "அனசூயா", text: "மன்னியுங்கள் முனிவரே! இது அவளது முதல் தவறு.", position: "bl" },
                  { speaker: "துர்வாசர்", text: "அடையாள மோதிரமே சாபத்தை நீக்கும்.", position: "tr" },
                ],
              },
            },
          },
          {
            panelIndex: 3,
            artKey: "comicShak4",
            imageUrl: "svg:comicShak4",
            visualPrompt: "Editorial storybook gouache illustration, close-up of a warm golden royal signet ring resting on delicate lotus leaves against emerald teal river water, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "Relieved, the friends decide to keep the secret—trusting the golden ring.",
                bubbles: [{ speaker: "Priyamvada", text: "His own seal rests on her hand. What could go wrong?", position: "br" }],
              },
              "hi-IN": {
                caption: "सखियाँ शकुन्तला को बिना बताए राज-मुद्रिका पर भरोसा करती हैं।",
                bubbles: [{ speaker: "प्रियंवदा", text: "महाराज की अँगूठी तो उसके हाथ में है। फिर डर कैसा?", position: "br" }],
              },
              "ta-IN": {
                caption: "அரச முத்திரை மோதிரத்தை நம்பி தோழிகள் அமைதி அடைகின்றனர்.",
                bubbles: [{ speaker: "பிரியம்வதை", text: "அரசரின் மோதிரம் அவள் கையில் உள்ளதே. என்ன நேர்ந்துவிடும்?", position: "br" }],
              },
            },
          },
        ],
        masteryScore: 0.58,
        nextReviewAt: "2026-12-25T07:00:00Z",
      },
      {
        id: "shak-act5",
        index: 2,
        title: "The Courtroom of Forgotten Promises",
        characterName: "King Dushyanta",
        characterRole: "Monarch of Hastinapura",
        characterAvatarKey: "dushyantaAvatar",
        keyterms: ["Dushyanta", "Shakuntala", "Saci Tirtha", "Signet Ring"],
        originalText: `शकुन्तला — (हस्तमवलोक्य) हा धिक्! अङ्गुलीयकशून्या मे अङ्गुलिः।
राजा — स्मरामि न त्वां तपोवनवासिनीम्।`,
        transliteration: `śakuntalā — (hastam avalokya) hā dhik! aṅgulīyakaśūnyā me aṅguliḥ.
rājā — smarāmi na tvāṁ tapovanavāsinīm.`,
        translations: {
          "en-IN": {
            formal: "Looking down at her bare finger, Shakuntala cries out in grief: the signet ring slipped away during her bath at Saci Tirtha. Blinded by the curse, King Dushyanta insists he has no memory of her.",
            conversational: "Shakuntala glances down and freezes—her finger is bare! The ring vanished in the sacred river. Dushyanta genuinely stares back like she’s a complete stranger.",
          },
          "hi-IN": {
            formal: "अपनी खाली अँगुली देखकर शकुन्तला व्याकुल हो जाती हैं—शची तीर्थ में स्नान के समय अँगूठी गिर गई थी। शाप से बंधे दुष्यन्त कहते हैं कि उन्हें कुछ भी स्मरण नहीं।",
            conversational: "शकुन्तला का हाथ खाली निकला—अँगूठी नदी में खो गई थी। और राजा ऐसे देखते हैं जैसे पहली बार मिल रहे हों।",
          },
        },
        glossary: [],
        keyFacts: [
          {
            id: "s5f1",
            statement: "The ring slipped into the waters of Saci Tirtha on the journey to the palace.",
            muddledVersion: "The ring was gifted to a wandering merchant on the highway.",
          },
        ],
        journeyNode: {
          locationName: "Court of Hastinapura",
          coreIdea: "A lost symbol leaves truth unheard",
          stampIcon: "crown",
          connectsTo: "Maricha’s Sky Ashram",
          summaryBullets: [
            "Shakuntala discovers her finger is bare before the court.",
            "Dushyanta’s memory remains sealed by Durvasa’s spell.",
            "Grief drives Shakuntala toward heaven’s sanctuary.",
          ],
          status: "unlocked",
        },
        comicPanels: [],
        masteryScore: 0.46,
        nextReviewAt: "2026-12-25T07:00:00Z",
      },
      {
        id: "shak-act7",
        index: 3,
        title: "Maricha’s Ashram & Reunion",
        keyterms: ["Bharata", "Maricha", "Shakuntala", "Dushyanta"],
        originalText: `सर्वदमनः — जृम्भस्व सिंह, दन्तान् ते गणयिष्ये।`,
        transliteration: `sarvadamanaḥ — jṛmbhasva siṁha, dantān te gaṇayiṣye.`,
        translations: {
          "en-IN": {
            formal: "Restored by the fisherman’s discovery of the ring, Dushyanta encounters a fearless young boy counting a lion cub’s teeth in Maricha’s celestial hermitage—his own son, Bharata.",
            conversational: "Once a fisherman finds the ring, memory floods back. Dushyanta tracks Shakuntala to a mountain ashram and finds a fearless little kid counting a lion cub’s teeth.",
          },
        },
        glossary: [],
        keyFacts: [],
        journeyNode: {
          locationName: "Maricha’s Sky Ashram",
          coreIdea: "Remembrance matures into humility and grace",
          stampIcon: "lotus",
          summaryBullets: [
            "A fisherman returns the ring found inside a fish.",
            "Memory returns and remorse humbles the king.",
            "Father, mother, and young Bharata reunite.",
          ],
          status: "locked",
        },
        comicPanels: [],
        masteryScore: 0.85,
      },
    ],
  },

  /* 2. Meghaduta — Sanskrit Poem (Demo: Geographic Book Journey Map) */
  {
    id: "meghaduta",
    title: "Meghaduta",
    author: "Kalidasa",
    sourceLanguage: "sa-IN",
    contentType: "sanskrit_classic",
    shelfLabel: "Sanskrit Poem",
    coverArtKey: "meghadutaCloud",
    subtitle: "The Cloud Messenger · Ramagiri to Alaka",
    dateLabel: "3 Stops · Map Ready",
    createdAt: "2026-12-14T08:00:00Z",
    bookmarked: false,
    chapters: [
      {
        id: "megha-1",
        index: 1,
        title: "Ramagiri: The First Monsoon Cloud",
        keyterms: ["Yaksha", "Ramagiri", "Ashadha", "Alakanagari", "Kalidasa"],
        originalText: `आषाढस्य प्रथमदिवसे मेघमाश्लिष्टसानुं
वप्रक्रीडापरिणतगजप्रेक्षणीयं ददर्श ॥`,
        transliteration: `āṣāḍhasya prathamadivase megham āśliṣṭasānuṁ
vaprakrīḍāpariṇatagajaprekṣaṇīyaṁ dadarśa ||`,
        translations: {
          "en-IN": {
            formal: "On the very first day of the monsoon month of Ashadha, the exiled Yaksha beheld a dark cloud clinging to the mountain ridge—majestic as a playful elephant lowering its forehead to butt a riverbank.",
            conversational: "On day one of the monsoon, the lonely Yaksha spots a massive raincloud hugging the hills—looking just like a giant elephant playfully ramming a muddy bank.",
          },
          "hi-IN": {
            formal: "आषाढ़ के प्रथम दिवस पर विरही यक्ष ने पर्वत-शिखर से लिपटे हुए मेघ को देखा, जो मानो तट से क्रीड़ा करते हुए झुके हुए विशाल गज जैसा प्रतीत होता था।",
            conversational: "आषाढ़ की पहली बारिश वाले दिन यक्ष ने पहाड़ से लिपटा बादल देखा—बिल्कुल ऐसे जैसे कोई हाथी मस्ती में नदी के टीले से टकरा रहा हो।",
          },
        },
        glossary: [
          { word: "आषाढस्य", transliteration: "āṣāḍhasya", sandhiSplit: "आषाढ + स्य (षष्ठी)", rootMeaning: "Of the month Ashadha (onset of monsoon)", contextNote: "Signals longing and renewal in classical Indian poetry." },
          { word: "आश्लिष्टसानुम्", transliteration: "āśliṣṭasānum", sandhiSplit: "आश्लिष्ट + सानुम्", rootMeaning: "Embracing the mountain peak", contextNote: "Personifies the cloud before the Yaksha even speaks to it." },
        ],
        keyFacts: [
          { id: "m1f1", statement: "The Yaksha spots the cloud on the first day of Ashadha on Ramagiri Hill.", muddledVersion: "He saw the cloud in mid-winter by the ocean shore." },
          { id: "m1f2", statement: "Kalidasa compares the cloud to an elephant playfully ramming a bank.", muddledVersion: "He compares the cloud to a bronze chariot." },
        ],
        journeyNode: {
          locationName: "Ramagiri",
          coreIdea: "Exile turns the monsoon sky into a messenger",
          stampIcon: "mountain",
          connectsTo: "Ujjayini",
          summaryBullets: [
            "An exiled Yaksha aches for news of his beloved in Alaka.",
            "First day of Ashadha brings a dark cloud over Ramagiri.",
            "He offers mountain blossoms and begs it to carry his message north.",
          ],
          keyQuote: "“On the first day of Ashadha, a cloud embraced the ridge.”",
          status: "mastered",
        },
        comicPanels: [
          {
            panelIndex: 0,
            artKey: "meghadutaCloud",
            imageUrl: "svg:meghadutaCloud",
            visualPrompt: "Editorial storybook gouache illustration of a sweeping indigo monsoon cloud curling over terracotta hills and a solitary figure offering white flowers, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "Exiled on Ramagiri Hill, the Yaksha greets the arriving monsoon.",
                bubbles: [{ speaker: "Yaksha", text: "Friend cloud, will you fly north to Alaka for me?", position: "tl" }],
              },
              "hi-IN": {
                caption: "रामगिरि पर्वत पर विरही यक्ष पहले मेघ का स्वागत करता है।",
                bubbles: [{ speaker: "यक्ष", text: "मित्र मेघ, क्या तुम उत्तर में अलकापुरी तक मेरा संदेश ले जाओगे?", position: "tl" }],
              },
            },
          },
          {
            panelIndex: 1,
            artKey: "meghadutaCity",
            imageUrl: "svg:meghadutaCity",
            visualPrompt: "Editorial storybook gouache illustration of sandstone domes, river lamps, and evening spires under drifting rainclouds, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "The route bends westward—no traveler skips the lantern-lit domes of Ujjayini.",
                bubbles: [{ speaker: "Narrator", text: "Wait for dusk bells at Mahakala temple before sailing onward.", position: "br" }],
              },
              "hi-IN": {
                caption: "मेघ का पथ पश्चिम की ओर मुड़ता है—उज्जयिनी की संध्या अद्वितीय है।",
                bubbles: [{ speaker: "कथावाचक", text: "आगे बढ़ने से पहले महाकाल की आरती के स्वर सुनना।", position: "br" }],
              },
            },
          },
        ],
        masteryScore: 0.88,
      },
      {
        id: "megha-2",
        index: 2,
        title: "Ujjayini: Detour of Lanterns & Bells",
        keyterms: ["Ujjayini", "Mahakala", "Yaksha", "Kalidasa"],
        originalText: `वक्रः पन्था यदपि भवतः प्रस्थितस्योत्तराशां
सौधोत्सङ्गप्रणयविमुखो मा स्म भूरुज्जयिन्याः ॥`,
        transliteration: `vakraḥ panthā yad api bhavataḥ prasthitasyottarāśāṁ
saudhotsaṅgapraṇayavimukho mā sma bhūr ujjayinyāḥ ||`,
        translations: {
          "en-IN": {
            formal: "Though the path bends slightly westward as you journey north, do not deprive yourself of resting over the curved balconies of Ujjayini.",
            conversational: "Even if it’s a slight detour on your way north, promise me you’ll pause over Ujjayini’s rooftops and take in the evening breeze.",
          },
        },
        glossary: [],
        keyFacts: [],
        journeyNode: {
          locationName: "Ujjayini",
          coreIdea: "Beauty justifies the longest detour",
          stampIcon: "temple",
          connectsTo: "Alakanagari",
          summaryBullets: [
            "The cloud must bend westward from its direct northern line.",
            "Scented incense, evening bells, and river lamps greet the storm.",
            "Geography becomes an emotional pilgrimage across India.",
          ],
          status: "unlocked",
        },
        comicPanels: [],
        masteryScore: 0.72,
        nextReviewAt: "2026-12-25T07:00:00Z",
      },
      {
        id: "megha-3",
        index: 3,
        title: "Alakanagari: City of White Palaces",
        keyterms: ["Alakanagari", "Kailasa", "Yaksha", "Kalidasa"],
        originalText: `विद्युत्वन्तं ललितवनिताः सेन्द्रचापं सचित्राः
संगीताय प्रहतमुरजाः स्निग्धगम्भीरघोषम् ॥`,
        transliteration: `vidyutvantaṁ lalitavanitāḥ sendracāpaṁ sacitrāḥ...`,
        translations: {
          "en-IN": {
            formal: "At last rises Alaka upon the slopes of Kailasa, where every house gleams like a crystal mirror and grief is dissolved inside gentle song.",
            conversational: "High on Mount Kailasa sits Alaka—rainbow roofs, music drifting out every window, waiting quietly for the Yaksha’s note.",
          },
        },
        glossary: [],
        keyFacts: [],
        journeyNode: {
          locationName: "Alakanagari",
          coreIdea: "Hope arrives faster than return",
          stampIcon: "cloud",
          summaryBullets: [
            "The cloud crowns Kailasa and descends to the Yaksha’s garden.",
            "It waits softly outside so the message brings peace, not fright.",
            "Separation ends with imagined reunion.",
          ],
          status: "locked",
        },
        comicPanels: [],
        masteryScore: 0.91,
      },
    ],
  },

  /* 3. Katha Upanishad — Vedic / Upanishad Dialogue (Shloka Decode + Comic) */
  {
    id: "katha",
    title: "Katha Upanishad",
    author: "Nachiketa & Yama",
    sourceLanguage: "sa-IN",
    contentType: "sanskrit_classic",
    shelfLabel: "Upanishad",
    coverArtKey: "kathaFire",
    subtitle: "The Good vs. The Pleasant · Dialogue with Death",
    dateLabel: "Valli I.2 · 3 Verses",
    createdAt: "2026-12-13T08:00:00Z",
    bookmarked: true,
    chapters: [
      {
        id: "katha-shreyas",
        index: 1,
        title: "Shreyas and Preyas: Two Paths",
        characterName: "Yama (Lord of Death)",
        characterRole: "Teacher at the Gate · Nachiketa’s Guide",
        characterAvatarKey: "yamaAvatar",
        keyterms: ["Nachiketa", "Yama", "Shreyas", "Preyas", "Atman", "Upanishad"],
        originalText: `अन्यच्छ्रेयोऽन्यदुतैव प्रेयस्ते उभे नानार्थे पुरुषं सिनीतः ।
तयोः श्रेय आददानस्य साधु भवति हीयतेऽर्थाद्य उ प्रेयो वृणीते ॥

उत्तिष्ठत जाग्रत प्राप्य वरान्निबोधत ।`,
        transliteration: `anyac chreyo 'nyad utaiva preyas te ubhe nānārthe puruṣaṁ sinītaḥ |
tayoḥ śreya ādadānasya sādhu bhavati hīyate 'rthād ya u preyo vṛṇīte ||

uttiṣṭhata jāgrata prāpya varān nibodhata |`,
        translations: {
          "en-IN": {
            formal: "The Good (Shreyas) is one thing, and the Pleasant (Preyas) is quite another; both bind a person to different ends. It goes well with the one who chooses the Good, while the one who chooses only the Pleasant falls short of the true aim.\n\nArise, awake, and learn by approaching the wise.",
            conversational: "What’s truly good for you and what feels easy right now are two totally different roads. Both pull at us—pick lasting growth and you thrive; chase quick comfort and you drift off course.\n\nSo wake up, get moving, and learn from people who know.",
          },
          "hi-IN": {
            formal: "श्रेय (कल्याणकारी) अलग है और प्रेय (तात्कालिक सुखद) अलग; ये दोनों मनुष्य को भिन्न-भिन्न प्रयोजनों से बाँधते हैं। जो श्रेय को चुनता है उसका कल्याण होता है, और जो केवल प्रेय को चुनता है वह लक्ष्य से भ्रष्ट हो जाता है।\n\nउठो, जागो और श्रेष्ठ गुरुओं से ज्ञान प्राप्त करो।",
            conversational: "जो सच में आपके लिए बेहतर है (श्रेय) और जो बस अभी आसान-मज़ेदार लगता है (प्रेय)—ये दो अलग रास्ते हैं। जो सही रास्ता चुनता है वह निखरता है।\n\nइसलिए उठो, जागो और समझदारों से सीखो।",
          },
          "ta-IN": {
            formal: "நன்மையானது (ஷ்ரேயஸ்) வேறு; இன்பமானது (ப்ரேயஸ்) வேறு. இவ்விரண்டும் மனிதனை வெவ்வேறு இலக்குகளுடன் பிணைக்கின்றன. நன்மையைத் தேர்ந்தெடுப்பவன் உயர்வடைகிறான்.",
            conversational: "நமக்கு உண்மையில் நல்லதும் இப்போதைக்கு இனிமையாகத் தோன்றுவதும் வேறு வேறு வழிகள். நல்லதைத் தேடுங்கள்; எழுங்கள், விழித்தெழுங்கள்!",
          },
        },
        glossary: [
          { word: "श्रेयः", transliteration: "śreyaḥ", sandhiSplit: "श्रेयस् (प्रथमा)", rootMeaning: "The enduringly good, noble, or liberating", contextNote: "Contrasted throughout the Upanishad with transient sensory pleasure." },
          { word: "प्रेयः", transliteration: "preyaḥ", sandhiSplit: "प्रेयस् (प्रथमा)", rootMeaning: "The immediately pleasant or tempting", contextNote: "Represents wealth, comfort, and short-term gratification offered by Yama as a test." },
          { word: "सिनीतः", transliteration: "sinītaḥ", sandhiSplit: "सि + लट् द्विवचन", rootMeaning: "They both bind", contextNote: "Dual verb agreeing with the pair Shreyas and Preyas." },
          { word: "निबोधत", transliteration: "nibodhata", sandhiSplit: "नि + बुध् + लोट्", rootMeaning: "Awaken deeply / understand", contextNote: "Famous imperative later popularized across modern India by Swami Vivekananda." },
        ],
        keyFacts: [
          { id: "k1f1", statement: "Yama distinguishes between Shreyas (the enduring good) and Preyas (the immediate pleasant).", muddledVersion: "Yama teaches that pleasure and goodness are always the exact same path." },
          { id: "k1f2", statement: "Nachiketa refuses gold, long life, and kingdoms in favor of self-knowledge.", muddledVersion: "Nachiketa eagerly traded his third wish for golden chariots." },
          { id: "k1f3", statement: "The famous line 'Utishtha jagrata' urges seekers to arise, awake, and learn from wise teachers.", muddledVersion: "It instructs travelers to remain asleep until dawn." },
        ],
        journeyNode: {
          locationName: "Hall of Yama",
          coreIdea: "Lasting clarity beats fleeting pleasure",
          stampIcon: "flame",
          summaryBullets: [
            "Young Nachiketa waits three nights without food at Yama’s door.",
            "Yama tests him with wealth and kingdoms; Nachiketa refuses.",
            "Two paths are named: Shreyas (good) vs. Preyas (pleasant).",
          ],
          keyQuote: "“Arise, awake, and learn by approaching the wise.”",
          status: "unlocked",
        },
        comicPanels: [
          {
            panelIndex: 0,
            artKey: "kathaFire",
            imageUrl: "svg:kathaFire",
            visualPrompt: "Editorial storybook gouache illustration, young seeker boy sitting calmly before a golden sacred fire lamp inside a minimalist indigo archway, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "Three days passed before Death returned home to honor his young guest.",
                bubbles: [{ speaker: "Yama", text: "Choose palaces, music, or centuries of life—just leave the soul alone.", position: "tr" }],
              },
              "hi-IN": {
                caption: "तीन प्रतीक्षा-रात्रियों के बाद यमराज बालक नचिकेता की परीक्षा लेते हैं।",
                bubbles: [{ speaker: "यमराज", text: "राज्य माँग लो, दीर्घायु माँग लो—पर आत्मा का प्रश्न छोड़ दो।", position: "tr" }],
              },
            },
          },
          {
            panelIndex: 1,
            artKey: "kathaFork",
            imageUrl: "svg:kathaFork",
            visualPrompt: "Editorial storybook gouache illustration of a sunlit forest crossroads with one calm winding mountain trail glowing teal and one glittering gilded dead-end trail, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "Nachiketa stood firm—and Yama smiled, revealing the two roads every mind faces.",
                bubbles: [
                  { speaker: "Nachiketa", text: "Pleasures fade by tomorrow. Teach me what lasts.", position: "bl" },
                  { speaker: "Yama", text: "You chose Shreyas over Preyas. Now listen.", position: "tr" },
                ],
              },
              "hi-IN": {
                caption: "नचिकेता अडिग रहे, तब यम ने दो मार्गों का भेद खोला।",
                bubbles: [
                  { speaker: "नचिकेता", text: "सुख कल मिट जाते हैं। मुझे वही सिखाएँ जो सत्य है।", position: "bl" },
                  { speaker: "यमराज", text: "तुमने प्रेय नहीं, श्रेय चुना। अब सुनो।", position: "tr" },
                ],
              },
            },
          },
        ],
        masteryScore: 0.64,
        nextReviewAt: "2026-12-25T07:00:00Z",
      },
    ],
  },

  /* 4. Thirukkural — Regional Tamil Classic */
  {
    id: "thirukkural",
    title: "Thirukkural",
    author: "Thiruvalluvar",
    sourceLanguage: "ta-IN",
    contentType: "regional_classic",
    shelfLabel: "Tamil Classic",
    coverArtKey: "kuralLamp",
    subtitle: "Chapter 40 · On Learning (Kalvi)",
    dateLabel: "Couplet 391 · Live Translate",
    createdAt: "2026-12-12T08:00:00Z",
    bookmarked: false,
    chapters: [
      {
        id: "kural-391",
        index: 1,
        title: "Learning Is Living Twice",
        keyterms: ["Thiruvalluvar", "Thirukkural", "Kalvi", "Kural"],
        originalText: `கற்க கசடறக் கற்பவை கற்றபின்
நிற்க அதற்குத் தக.

எண்ணென்ப ஏனை எழுத்தென்ப இவ்விரண்டும்
கண்ணென்ப வாழும் உயிர்க்கு.`,
        transliteration: `kaṟka kasaḍaṟak kaṟpavai kaṟṟapiṉ
niṟka ataṟkut taka.

eṇṇeṉba ēṉai eḻutteṉba ivviraṇḍum
kaṇṇeṉba vāḻum uyirkku.`,
        translations: {
          "en-IN": {
            formal: "Learn thoroughly all that is worthy to be learned, without flaw; and having learned it, live in a manner worthy of that knowledge.\n\nNumbers and letters—these two, the wise say, are the twin eyes of living souls.",
            conversational: "Learn what truly matters—deeply, without sloppy shortcuts. Then actually live by it.\n\nThink of numbers and words as the two eyes that let a human being really see the world.",
          },
          "hi-IN": {
            formal: "सीखने योग्य विषयों को निर्दोष रूप से गहराई के साथ सीखो, और सीखने के पश्चात उसी ज्ञान के अनुरूप आचरण करो।\n\nगणित और अक्षर—ये दोनों ही जीवित प्राणियों की दो आँखें हैं।",
            conversational: "जो ज़रूरी है उसे पूरी ईमानदारी और गहराई से सीखो—और फिर ज़िंदगी में उसे जीकर दिखाओ।\n\nसंख्याएँ और अक्षर इंसान की दो आँखें हैं।",
          },
          "bn-IN": {
            formal: "যা শেখার যোগ্য তা নিখুঁতভাবে গভীর করে শেখো, এবং শেখার পর সেই জ্ঞান অনুযায়ী জীবনযাপন করো। সংখ্যা ও অক্ষর—এই দুটিই মানুষের দুই চোখ।",
            conversational: "ভালোভাবে শেখো, আর শেখার পর সেই অনুযায়ী চলো। সংখ্যা আর অক্ষরই হলো মানুষের দুটি চোখ।",
          },
        },
        glossary: [
          { word: "கசடற", transliteration: "kasaḍaṟa", sandhiSplit: "கசடு + அற", rootMeaning: "Without blemish or flaw", contextNote: "Advocates precision and clarity rather than shallow memorization." },
          { word: "நிற்க", transliteration: "niṟka", sandhiSplit: "நில் + க (வியங்கோள்)", rootMeaning: "Stand firmly / embody", contextNote: "Links study directly to daily character and conduct." },
        ],
        keyFacts: [
          { id: "t1f1", statement: "Kural 391 pairs flawless learning with living accordingly.", muddledVersion: "It says reading alone matters regardless of behavior." },
          { id: "t1f2", statement: "Kural 392 calls numbers and letters the two eyes of living beings.", muddledVersion: "It calls gold and silver the two eyes of life." },
        ],
        journeyNode: {
          locationName: "Palm-Leaf Veranda",
          coreIdea: "Knowledge becomes sight when lived",
          stampIcon: "lamp",
          summaryBullets: [
            "Learn worthy things without flaw or shortcut.",
            "Stand firmly in your daily conduct after learning.",
            "Numbers and letters serve as twin eyes for the mind.",
          ],
          status: "unlocked",
        },
        comicPanels: [
          {
            panelIndex: 0,
            artKey: "kuralLamp",
            imageUrl: "svg:kuralLamp",
            visualPrompt: "Editorial storybook gouache illustration of a brass oil lamp illuminating rolled palm-leaf manuscripts on a calm cream veranda beside green palms, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "Morning light warms the palm leaves where seven concise Tamil words hold a lifetime.",
                bubbles: [{ speaker: "Thiruvalluvar", text: "Learn cleanly—then stand worthy of what you learned.", position: "tl" }],
              },
              "ta-IN": {
                caption: "ஏழு சொற்களில் வாழ்க்கை தத்துவத்தைச் சுருக்கும் திருக்குறள்.",
                bubbles: [{ speaker: "திருவள்ளுவர்", text: "கசடறக் கற்று, அதன் வழி நடப்பதே மெய்யறிவு.", position: "tl" }],
              },
              "hi-IN": {
                caption: "केवल सात तमिल शब्दों में जीवन भर का सार।",
                bubbles: [{ speaker: "तिरुवल्लुवर", text: "दोषरहित सीखो, और उसी के अनुसार जियो।", position: "tl" }],
              },
            },
          },
        ],
        masteryScore: 0.78,
      },
    ],
  },

  /* 5. AI and Relational Deskilling — Research Paper */
  {
    id: "deskilling",
    title: "AI and Relational Deskilling: Clinical Expertise",
    author: "Effy Vayena & Alessandro Blasimme",
    sourceLanguage: "en-IN",
    contentType: "research_paper",
    shelfLabel: "Research Paper",
    coverArtKey: "aiStamp",
    coverUrl: "/art/ai-stamp.jpg",
    subtitle: "NEJM AI · Dec 16, 2026 · Perspective",
    dateLabel: "NEJM AI · Dec 16",
    createdAt: "2026-12-16T08:00:00Z",
    bookmarked: true,
    chapters: [
      {
        id: "deskilling-abs",
        index: 1,
        title: "Abstract & Relational Core",
        keyterms: ["deskilling", "clinical reasoning", "relational skills", "ethical deliberation", "longitudinal research"],
        originalText: `Concerns about AI-driven deskilling in medicine have predominantly revolved around the deterioration of clinical reasoning. This reading is justified but incomplete. Clinical expertise also comprises relational skills, teamwork, communication, emotional intelligence, and ethical deliberation — which may deteriorate when routinely delegated to AI. Safeguarding them requires clinicians trained in precisely the skills at risk of erosion, longitudinal research across the full spectrum of clinical expertise, and AI designed to favor deliberation and leave room for clinicians’ own judgment.`,
        translations: {
          "en-IN": {
            formal: `Concerns about AI-driven deskilling in medicine have predominantly revolved around the deterioration of clinical reasoning. This reading is justified but incomplete. Clinical expertise also comprises relational skills, teamwork, communication, emotional intelligence, and ethical deliberation — which may deteriorate when routinely delegated to AI.`,
            conversational: `Most worries about AI dulling doctors’ minds focus only on diagnosis logic. That matters, sure—but medicine is also empathy, teamwork, tough conversations, and ethical judgment. Hand all of that to AI routinely, and those human muscles quietly shrink too.`,
          },
          "hi-IN": {
            formal: `चिकित्सा में AI-जनित कौशल-क्षरण की चिंताएँ मुख्यतः नैदानिक तर्क के कमजोर होने तक सीमित रही हैं। यह दृष्टि उचित है, पर अधूरी है। चिकित्सा विशेषज्ञता में संवादात्मक कौशल, टीमवर्क, भावनात्मक बुद्धिमत्ता और नैतिक चिंतन भी शामिल हैं।`,
            conversational: `AI से डॉक्टरों की सोच कमजोर होने की ज़्यादातर बहस सिर्फ़ डायग्नोसिस तक सीमित है। पर असली डॉक्टरी में भरोसा, बातचीत, टीमवर्क और नैतिक फैसले भी हैं—अगर ये भी AI के हवाले हो गए, तो ये हुनर धीरे-धीरे घट जाएँगे।`,
          },
          "ta-IN": {
            formal: `மருத்துவத்தில் AI-ஆல் ஏற்படும் திறன் குறைப்பு குறித்த கவலைகள் பெரும்பாலும் நோயறிதல் தர்க்கத்தைச் சுற்றியே உள்ளன. ஆனால் மருத்துவ நிபுணத்துவம் என்பது தொடர்பாடல், குழுப்பணி, உணர்ச்சி நுண்ணறிவு மற்றும் நெறிமுறை சிந்தனையையும் உள்ளடக்கியது.`,
            conversational: `மருத்துவர்களின் திறன் குறையும் என்ற பயம் பெரும்பாலும் நோயறிதலைப் பற்றியதுதான். ஆனால் மனிதத் தொடர்பு, குழுப்பணி மற்றும் நெறிமுறை முடிவுகளும் அதே அளவு முக்கியம்.`,
          },
        },
        glossary: [
          { word: "deskilling", transliteration: "—", sandhiSplit: "de- + skill + -ing", rootMeaning: "Gradual erosion of practiced mastery when tasks are automated", contextNote: "Extended here beyond cognitive diagnosis to interpersonal care." },
          { word: "deliberation", transliteration: "—", sandhiSplit: "de- + libra (weigh)", rootMeaning: "Slow, reflective weighing of competing values and evidence", contextNote: "Authors argue AI UX should slow down and support judgment rather than bypass it." },
        ],
        keyFacts: [
          { id: "d1f1", statement: "Debates focus mostly on clinical reasoning, missing relational skills, communication, teamwork, and ethical deliberation.", muddledVersion: "The paper argues AI improves empathy automatically and eliminates teamwork." },
          { id: "d1f2", statement: "Safeguarding expertise requires targeted training, longitudinal research, and AI designed to favor human deliberation.", muddledVersion: "The authors suggest banning medical AI permanently." },
        ],
        journeyNode: {
          locationName: "Problem & Thesis",
          coreIdea: "Deskilling threatens empathy, not just logic",
          stampIcon: "microchip",
          connectsTo: "Design Safeguards",
          summaryBullets: [
            "Current AI worries center on diagnostic reasoning alone.",
            "Relational skills, teamwork, and ethics erode if delegated blindly.",
            "Three safeguards: training, longitudinal measurement, deliberative UX.",
          ],
          keyQuote: "“AI designed to favor deliberation and leave room for clinicians’ own judgment.”",
          status: "unlocked",
        },
        comicPanels: [
          {
            panelIndex: 0,
            artKey: "aiDiscovery",
            imageUrl: "/art/ai-discovery.jpg",
            visualPrompt: "Editorial risograph illustration of a navy processor chip with glowing gold nodes radiating geometric circuits on warm coral paper, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "Visual Explainer · Panel 1: Automation speeds up drafts—but what quietly fades?",
                bubbles: [{ speaker: "Researcher", text: "Diagnosis is only half the craft of medicine.", position: "tl" }],
              },
              "hi-IN": {
                caption: "विज़ुअल एक्सप्लेनर · पैनल 1: ऑटोमेशन से गति बढ़ती है, पर क्या चुपचाप कम होता है?",
                bubbles: [{ speaker: "शोधकर्ता", text: "सिर्फ़ निदान ही पूरी डॉक्टरी नहीं है।", position: "tl" }],
              },
            },
          },
          {
            panelIndex: 1,
            artKey: "aiStamp",
            imageUrl: "/art/ai-stamp.jpg",
            visualPrompt: "Editorial postage stamp risograph illustration of a diamond microchip on lavender with circuit traces, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "Visual Explainer · Panel 2: Build AI that prompts reflection instead of replacing it.",
                bubbles: [{ speaker: "Clinician", text: "Show options and trade-offs—let me decide with the patient.", position: "br" }],
              },
              "hi-IN": {
                caption: "विज़ुअल एक्सप्लेनर · पैनल 2: ऐसा AI बनाएँ जो चिंतन को बढ़ावा दे।",
                bubbles: [{ speaker: "चिकित्सक", text: "विकल्प और कारण दिखाएँ—अंतिम फैसला मरीज़ के साथ मेरा हो।", position: "br" }],
              },
            },
          },
        ],
        masteryScore: 0.62,
        nextReviewAt: "2026-12-25T07:00:00Z",
      },
      {
        id: "deskilling-safeguards",
        index: 2,
        title: "Architecture of Deliberative AI",
        keyterms: ["deliberation", "uncertainty intervals", "longitudinal studies", "clinical judgment"],
        originalText: `Rather than delivering single frictionless verdicts, medical AI tools should surface uncertainty intervals, counter-evidence, and room for joint human deliberation.`,
        translations: {
          "en-IN": {
            formal: "Medical AI tools should surface uncertainty intervals, counter-evidence, and room for joint human deliberation.",
            conversational: "Good AI leaves healthy friction: it shows uncertainty and nudges the human to weigh the patient’s story.",
          },
        },
        glossary: [],
        keyFacts: [],
        journeyNode: {
          locationName: "Design Safeguards",
          coreIdea: "Healthy friction protects clinical judgment",
          stampIcon: "shield",
          summaryBullets: [
            "Surface calibrated uncertainty instead of single verdicts.",
            "Train clinicians specifically on high-erosion relational skills.",
            "Run longitudinal studies tracking expertise across years.",
          ],
          status: "locked",
        },
        comicPanels: [],
        masteryScore: 0.8,
      },
    ],
  },

  /* 6. Atomic Habits — Global Non-Fiction (Visual Explainer + Voice Recall) */
  {
    id: "atomic-habits",
    title: "Atomic Habits (Sample Chapter)",
    author: "James Clear",
    sourceLanguage: "en-IN",
    contentType: "nonfiction",
    shelfLabel: "Non-Fiction",
    coverArtKey: "habitsLoop",
    subtitle: "Ch. 1 · The Surprising Power of 1% Gains",
    dateLabel: "Non-Fiction · 4-panel",
    createdAt: "2026-12-11T08:00:00Z",
    bookmarked: false,
    chapters: [
      {
        id: "atomic-ch1",
        index: 1,
        title: "Compounding & Identity-Based Habits",
        keyterms: ["compound", "1 percent", "systems", "goals", "plateau", "identity"],
        originalText: `You do not rise to the level of your goals. You fall to the level of your systems. Getting 1 percent better every day counts for a lot in the long run—37 times better by the end of a year—yet early progress hides inside the Plateau of Latent Potential, just like an ice cube refusing to melt until the room crosses 32 degrees.`,
        translations: {
          "en-IN": {
            formal: "You do not rise to the level of your goals. You fall to the level of your systems. Small 1% daily improvements compound remarkably over a year, though visible breakthroughs lag inside the Plateau of Latent Potential.",
            conversational: "Goals don’t carry you—daily systems do. Just 1% better a day makes you 37x stronger in a year, even when weeks feel flat like warming an ice cube from 25° to 31° before it suddenly melts at 32°.",
          },
          "hi-IN": {
            formal: "आप अपने लक्ष्यों के स्तर तक नहीं उठते, बल्कि अपनी प्रणालियों के स्तर तक गिरते हैं। प्रतिदिन मात्र 1% सुधार वर्ष भर में अद्भुत रूप से संचित होता है।",
            conversational: "लक्ष्य नहीं, रोज़ का सिस्टम आपको आगे ले जाता है। हर दिन बस 1% सुधार साल भर में 37 गुना परिणाम देता है—जैसे बर्फ़ 31 डिग्री तक नहीं पिघलती, और 32 होते ही बदल जाती है।",
          },
        },
        glossary: [],
        keyFacts: [
          { id: "a1f1", statement: "You do not rise to the level of your goals; you fall to the level of your systems.", muddledVersion: "Systems are optional once your goal is ambitious enough." },
          { id: "a1f2", statement: "Early progress stays invisible inside the Plateau of Latent Potential until a threshold is crossed.", muddledVersion: "Habits always show linear results from day one." },
        ],
        journeyNode: {
          locationName: "Plateau of Potential",
          coreIdea: "Systems compound invisibly before breaking through",
          stampIcon: "stairs",
          summaryBullets: [
            "1% daily improvement compounds to ~37x over 365 days.",
            "Goals set direction; systems determine actual progress.",
            "Breakthroughs happen after stored quiet effort crosses a threshold.",
          ],
          keyQuote: "“You fall to the level of your systems.”",
          status: "unlocked",
        },
        comicPanels: [
          {
            panelIndex: 0,
            artKey: "habitsLoop",
            imageUrl: "svg:habitsLoop",
            visualPrompt: "Editorial storybook gouache diagram of small warm cream steps rising steeply along an emerald-teal exponential curve against soft cream paper, NO text, NO letters, NO speech bubbles",
            overlays: {
              "en-IN": {
                caption: "Visual Explainer · Daily 1% systems look flat at first, then curve skyward.",
                bubbles: [{ speaker: "Coach", text: "Don’t panic in week two—you’re warming the ice cube.", position: "tl" }],
              },
              "hi-IN": {
                caption: "विज़ुअल एक्सप्लेनर · रोज़ाना 1% का सुधार शुरू में धीमा दिखता है।",
                bubbles: [{ speaker: "कोच", text: "दूसरे हफ़्ते निराश न हों—अभी बर्फ़ गर्म हो रही है।", position: "tl" }],
              },
            },
          },
        ],
        masteryScore: 0.71,
        nextReviewAt: "2026-12-25T07:00:00Z",
      },
    ],
  },
];

export const SEED_DIARY: DiaryDay[] = [
  { dayLabel: "S", date: 19, month: "Dec", minutesRead: 0, itemsCompleted: 0 },
  { dayLabel: "M", date: 20, month: "Dec", artKey: "diary14", completedDocTitle: "AI & Relational Deskilling", minutesRead: 18, itemsCompleted: 2 },
  { dayLabel: "T", date: 21, month: "Dec", artKey: "diary15", completedDocTitle: "Thirukkural Ch. 40", minutesRead: 12, itemsCompleted: 1 },
  { dayLabel: "W", date: 22, month: "Dec", artKey: "diary16", completedDocTitle: "Meghaduta · Ramagiri", minutesRead: 22, itemsCompleted: 2 },
  { dayLabel: "T", date: 23, month: "Dec", artKey: "diary17", completedDocTitle: "Atomic Habits Ch. 1", minutesRead: 15, itemsCompleted: 1 },
  { dayLabel: "F", date: 24, month: "Dec", artKey: "diary18", completedDocTitle: "Katha Upanishad I.2", minutesRead: 24, itemsCompleted: 2 },
  { dayLabel: "S", date: 25, month: "Dec", artKey: "comicShak4", completedDocTitle: "Shakuntalam Act IV", minutesRead: 14, itemsCompleted: 1, isToday: true },
];

export const SEED_NOTES: SavedNote[] = [
  {
    id: "note-shloka-1",
    documentId: "katha",
    chapterId: "katha-shreyas",
    kind: "shloka_card",
    title: "Katha Upanishad · I.2.2",
    originalText: "अन्यच्छ्रेयोऽन्यदुतैव प्रेयस्ते उभे नानार्थे पुरुषं सिनीतः ।",
    transliteration: "anyac chreyo 'nyad utaiva preyas te ubhe nānārthe puruṣaṁ sinītaḥ",
    translatedText: "The Good is one thing and the Pleasant is quite another; both bind a person to different ends.",
    targetLang: "en-IN",
    masteryScore: 0.84,
    createdAt: "2026-12-24T19:10:00Z",
  },
  {
    id: "note-shloka-2",
    documentId: "thirukkural",
    chapterId: "kural-391",
    kind: "shloka_card",
    title: "Thirukkural · 391",
    originalText: "கற்க கசடறக் கற்பவை கற்றபின் நிற்க அதற்குத் தக.",
    transliteration: "kaṟka kasaḍaṟak kaṟpavai kaṟṟapiṉ niṟka ataṟkut taka",
    translatedText: "Learn thoroughly all that is worthy, then live firmly in accordance with what you learned.",
    targetLang: "en-IN",
    masteryScore: 0.78,
    createdAt: "2026-12-21T08:45:00Z",
  },
  {
    id: "note-highlight-1",
    documentId: "deskilling",
    chapterId: "deskilling-abs",
    kind: "highlight",
    title: "NEJM AI · Deliberative Design",
    originalText: "AI designed to favor deliberation and leave room for clinicians’ own judgment.",
    translatedText: "AI designed to favor deliberation and leave room for clinicians’ own judgment.",
    targetLang: "en-IN",
    createdAt: "2026-12-23T14:20:00Z",
  },
  {
    id: "note-voice-1",
    documentId: "atomic-habits",
    chapterId: "atomic-ch1",
    kind: "voice_note",
    title: "20s Reflection · Compounding Systems",
    originalText: "Goals set direction, but daily systems determine whether progress actually survives the flat early phase.",
    translatedText: "Goals set direction, but daily systems determine whether progress actually survives the flat early phase.",
    targetLang: "en-IN",
    masteryScore: 0.71,
    createdAt: "2026-12-23T21:05:00Z",
  },
];

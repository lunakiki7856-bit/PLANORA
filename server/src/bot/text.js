// Bot messages in every supported language. Add a new language by adding one more block.
export const BOT_TEXT = {
  en: {
    welcome: (n) => `Welcome to PLANORA, ${n}.\nPlan your life. Make it happen.\n\nOpen the app to create plans, track progress and talk to ZURI.`,
    open: 'Open PLANORA', openHint: 'Tap the button to open PLANORA.',
    noUrl: 'The app address is not configured yet. Please try again later.',
    noPlans: 'You have no active plans yet. Open PLANORA to create one.',
    plansTitle: 'Your active plans', noToday: 'Nothing is scheduled for today.', todayTitle: 'Today',
    done: 'done', overdue: 'overdue',
    progress: (d, t, s) => `Tasks completed: ${d} of ${t}\nCurrent streak: ${s} day(s)`,
    zuri: 'ZURI lives inside the app. Open PLANORA and tap ZURI to start.',
    settings: 'Change language, theme and notifications inside the app.',
    help: 'Commands:\n/start - welcome\n/app - open PLANORA\n/plans - active plans\n/today - today\'s tasks\n/progress - your progress\n/zuri - talk to ZURI\n/premium - Premium status\n/paysupport - payment help\n/terms - Premium terms\n/privacy - your data\n/settings - settings\n/help - this message',
    needStart: 'Open PLANORA first to create your account.',
    summary: (n, tasks) => `Good morning, ${n}.\n${tasks.length ? `Today you have:\n${tasks.map((t) => `- ${t}`).join('\n')}` : 'Nothing is scheduled today. A good moment to plan something.'}`,
    reminder: (tasks) => `Still open today:\n${tasks.map((t) => `- ${t}`).join('\n')}`,
    deadline: (title, when) => `Deadline ${when}: ${title}`, tomorrow: 'tomorrow', todayWord: 'today',
    letterArrived: 'A letter from your past self has arrived. Open PLANORA, then More > Future Me, to read it.',
    invoiceTitle: (p) => (p === 'monthly' ? 'PLANORA Premium, 1 month' : 'PLANORA Premium, 1 year'),
    invoiceDescription: (p) => (p === 'monthly' ? 'Higher limits for ZURI, savings goals, dream boards, photos and Future Me letters. Renews every 30 days; cancel any time in Telegram.' : 'Higher limits for ZURI, savings goals, dream boards, photos and Future Me letters for 365 days. One payment, no renewal.'),
    premiumThanks: (d) => `Thank you. PLANORA Premium is active until ${d}.`,
    premiumSoon: (d) => `Your PLANORA Premium ends on ${d}. Open the app, then More > Premium, to renew.`,
    premiumEnded: 'Your PLANORA Premium has ended. Everything you saved is still yours; only the higher limits are off. You can renew in More > Premium.',
    premiumInfo: (active, d) => (active ? `PLANORA Premium is active until ${d}.` : 'You do not have PLANORA Premium. Open the app, then More > Premium.'),
    paysupport: 'Payment help: Premium is paid with Telegram Stars. If a payment did not unlock Premium, or you want a refund, write to the app owner, Diana Alemayehu, through this bot\'s contact link and include the time of the payment. Refunds are handled through Telegram.',
    privacy: 'Your data is yours. PLANORA stores your plans, tasks, ZURI conversations and saved memories, savings goals, focus history, Memory Lane, Dream Board, Future Me letters and photos only to run the app for you. Nobody on the team can read them: the admin tools show totals only. In the app, Profile > Privacy lets you delete all of this content (your account stays) or delete your account completely. What is kept: if you paid with Telegram Stars, a minimal payment record (Telegram id, amount, date, payment id, no content) is kept for payment, refund and legal reasons. If you have a monthly subscription, cancel it in Telegram too, because deleting your account does not stop Telegram from charging you.',
    terms: 'PLANORA Premium is an optional digital subscription paid in Telegram Stars. The monthly plan renews every 30 days until you cancel it in Telegram; the yearly plan is a single payment. Your data stays yours whether or not you subscribe.',
  },
  am: {
    welcome: (n) => `እንኳን ወደ PLANORA በደህና መጡ፣ ${n}።\nሕይወትዎን ያቅዱ። እውን ያድርጉት።\n\nእቅዶችን ለመፍጠር፣ እድገትዎን ለመከታተል እና ከዙሪ ጋር ለመነጋገር መተግበሪያውን ይክፈቱ።`,
    open: 'PLANORA ክፈት', openHint: 'PLANORAን ለመክፈት አዝራሩን ይንኩ።',
    noUrl: 'የመተግበሪያው አድራሻ ገና አልተዋቀረም። እባክዎ ቆይተው ይሞክሩ።',
    noPlans: 'እስካሁን ንቁ እቅድ የለዎትም። አንድ ለመፍጠር PLANORAን ይክፈቱ።',
    plansTitle: 'ንቁ እቅዶችዎ', noToday: 'ለዛሬ ምንም የተያዘ ተግባር የለም።', todayTitle: 'ዛሬ',
    done: 'ተጠናቋል', overdue: 'ጊዜው አልፏል',
    progress: (d, t, s) => `የተጠናቀቁ ተግባራት፦ ከ${t} ውስጥ ${d}\nተከታታይ ቀናት፦ ${s}`,
    zuri: 'ዙሪ በመተግበሪያው ውስጥ ትገኛለች። PLANORAን ከፍተው ዙሪን ይንኩ።',
    zuriMale: 'ዙሪ በመተግበሪያው ውስጥ ይገኛል። PLANORAን ከፍተው ዙሪን ይንኩ።',
    settings: 'ቋንቋ፣ ገጽታ እና ማሳወቂያዎችን በመተግበሪያው ውስጥ መቀየር ይችላሉ።',
    help: 'ትዕዛዞች፦\n/start - እንኳን ደህና መጡ\n/app - PLANORAን ክፈት\n/plans - ንቁ እቅዶች\n/today - የዛሬ ተግባራት\n/progress - እድገትዎ\n/zuri - ከዙሪ ጋር ተነጋገሩ\n/premium - የፕሪሚየም ሁኔታ\n/paysupport - የክፍያ እርዳታ\n/terms - የፕሪሚየም ውሎች\n/privacy - የእርስዎ መረጃ\n/settings - ቅንብሮች\n/help - ይህ መልእክት',
    needStart: 'መጀመሪያ መለያ ለመፍጠር PLANORAን ይክፈቱ።',
    summary: (n, tasks) => `እንደምን አደሩ፣ ${n}።\n${tasks.length ? `ዛሬ የሚጠብቁዎት ተግባራት፦\n${tasks.map((t) => `- ${t}`).join('\n')}` : 'ለዛሬ የተያዘ ተግባር የለም። አንድ ነገር ለማቀድ ጥሩ ጊዜ ነው።'}`,
    reminder: (tasks) => `ዛሬ ገና ያልተጠናቀቁ ተግባራት፦\n${tasks.map((t) => `- ${t}`).join('\n')}`,
    deadline: (title, when) => `የመጨረሻ ቀን ${when}፦ ${title}`, tomorrow: 'ነገ', todayWord: 'ዛሬ',
    letterArrived: 'ከቀድሞ ራስዎ የተላከ ደብዳቤ ደርሷል። PLANORAን ከፍተው ተጨማሪ > ለወደፊት እኔ ውስጥ ያንብቡት።',
    invoiceTitle: (p) => (p === 'monthly' ? 'PLANORA ፕሪሚየም፣ 1 ወር' : 'PLANORA ፕሪሚየም፣ 1 ዓመት'),
    invoiceDescription: (p) => (p === 'monthly' ? 'ለዙሪ፣ ለቁጠባ ግቦች፣ ለህልም ሰሌዳ፣ ለፎቶዎች እና ለወደፊት እኔ ደብዳቤዎች ከፍተኛ ገደብ። በየ30 ቀኑ ይታደሳል፤ በቴሌግራም በማንኛውም ጊዜ መሰረዝ ይችላሉ።' : 'ለዙሪ፣ ለቁጠባ ግቦች፣ ለህልም ሰሌዳ፣ ለፎቶዎች እና ለወደፊት እኔ ደብዳቤዎች ለ365 ቀናት ከፍተኛ ገደብ። አንድ ጊዜ ክፍያ፣ ራስ-ሰር እድሳት የለም።'),
    premiumThanks: (d) => `አመሰግናለሁ። PLANORA ፕሪሚየም እስከ ${d} ድረስ ንቁ ነው።`,
    premiumSoon: (d) => `የPLANORA ፕሪሚየምዎ በ${d} ያበቃል። ለማደስ መተግበሪያውን ከፍተው ተጨማሪ > ፕሪሚየም ይሂዱ።`,
    premiumEnded: 'የPLANORA ፕሪሚየምዎ አብቅቷል። የቆጠቡት ሁሉ የእርስዎ ነው፤ ከፍተኛ ገደቦቹ ብቻ ጠፍተዋል። በተጨማሪ > ፕሪሚየም ማደስ ይችላሉ።',
    premiumInfo: (active, d) => (active ? `PLANORA ፕሪሚየም እስከ ${d} ድረስ ንቁ ነው።` : 'PLANORA ፕሪሚየም የለዎትም። መተግበሪያውን ከፍተው ተጨማሪ > ፕሪሚየም ይሂዱ።'),
    paysupport: 'የክፍያ እርዳታ፦ ፕሪሚየም በቴሌግራም ስታርስ ይከፈላል። ክፍያው ፕሪሚየምን ካልከፈተ ወይም ገንዘብ መመለስ ከፈለጉ የመተግበሪያውን ባለቤት ዲያና አለማየሁን ያነጋግሩ፤ የክፍያውን ሰዓት ያካትቱ። ገንዘብ መመለስ በቴሌግራም በኩል ይከናወናል።',
    privacy: 'መረጃዎ የእርስዎ ነው። PLANORA እቅዶችዎን፣ ተግባራትዎን፣ ከዙሪ ጋር ያደረጓቸውን ንግግሮች እና የተቀመጡ ትዝታዎችን፣ የቁጠባ ግቦችን፣ የትኩረት ታሪክን፣ የትዝታ መንገድን፣ የህልም ሰሌዳን፣ የወደፊት እኔ ደብዳቤዎችን እና ፎቶዎችን የሚያከማቸው መተግበሪያውን ለእርስዎ ለማስኬድ ብቻ ነው። ማንም የቡድን አባል ሊያነባቸው አይችልም፤ የአስተዳዳሪ መሳሪያዎች ድምርን ብቻ ያሳያሉ። በመተግበሪያው ውስጥ መገለጫ > ግላዊነት ይህንን ይዘት ሁሉ (መለያዎ ይቀራል) ወይም መለያዎን ሙሉ በሙሉ እንዲሰርዙ ያስችልዎታል። የሚቀመጠው፦ በቴሌግራም ስታርስ ከከፈሉ ለክፍያ፣ ለገንዘብ መመለስ እና ለሕግ ምክንያቶች አነስተኛ የክፍያ መዝገብ (የቴሌግራም መታወቂያ፣ መጠን፣ ቀን፣ የክፍያ መለያ፤ ምንም ይዘት የለውም) ይቀመጣል። ወርሃዊ ምዝገባ ካለዎት በቴሌግራም ውስጥም ይሰርዙት፤ መለያዎን መሰረዝ ቴሌግራም ገንዘብ ከመቁረጥ አያቆመውም።',
    terms: 'PLANORA ፕሪሚየም በቴሌግራም ስታርስ የሚከፈል አማራጭ ዲጂታል ምዝገባ ነው። ወርሃዊው እቅድ በቴሌግራም እስኪሰርዙት ድረስ በየ30 ቀኑ ይታደሳል፤ ዓመታዊው አንድ ጊዜ ክፍያ ነው። ምዝገባ ቢኖርዎትም ባይኖርዎትም መረጃዎ የእርስዎ ነው።',
  },
};
export const bt = (lang) => BOT_TEXT[lang] || BOT_TEXT.en;

// Added to /privacy while ZURI runs on Google's free tier.
export const geminiPrivacy = (lang, gender) => (lang === 'am'
  ? gender === 'male'
    ? 'ዙሪ የGoogle Gemini ነፃ አገልግሎትን ይጠቀማል። ለዙሪ የሚልኩት እና ዙሪ ስለ እርስዎ የያዛቸው መረጃዎች ወደ Google ይላካሉ፤ Google ምርቶቹን ለማሻሻል ሊጠቀምባቸው ይችላል፤ ሰዎችም ሊያነቧቸው ይችላሉ።'
    : 'ዙሪ የGoogle Gemini ነፃ አገልግሎትን ትጠቀማለች። ለዙሪ የሚልኩት እና ዙሪ ስለ እርስዎ የያዘቻቸው መረጃዎች ወደ Google ይላካሉ፤ Google ምርቶቹን ለማሻሻል ሊጠቀምባቸው ይችላል፤ ሰዎችም ሊያነቧቸው ይችላሉ።'
  : `ZURI uses Google Gemini’s free service. What you send ZURI, and what ${gender === 'male' ? 'he' : 'she'} knows about you, goes to Google, which may use it to improve its products, and people may read it.`);

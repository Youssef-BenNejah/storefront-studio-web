import type { ArtDescriptor, BusinessType, Category, Language, Product } from "@/types/store";
import { mulberry32 } from "@/lib/random/seeded";

export type LocalText = Record<Language, string>;
const t = (en: string, fr: string, ar: string): LocalText => ({ en, fr, ar });
interface CatalogSeed {
  label: LocalText;
  categories: LocalText[];
  products: { name: LocalText; price: number }[];
  detail: LocalText;
  hero: { title: LocalText; subtitle: LocalText; cta: LocalText; announcement: LocalText };
}

export const catalogSeeds: Record<BusinessType, CatalogSeed> = {
  fashion: {
    label: t("Fashion & apparel", "Mode & vêtements", "الأزياء والملابس"),
    categories: [
      "Dresses|Robes|فساتين",
      "Knitwear|Maille|ملابس محاكة",
      "Tailoring|Pantalon|قمصان",
      "Outerwear|Manteaux|معاطف",
      "Accessories|Accessoires|إكسسوارات",
      "Essentials|Essentiels|أساسيات",
    ].map((x) => {
      const [en = "", fr = "", ar = ""] = x.split("|");
      return t(en, fr, ar);
    }),
    products: [
      { name: t("Aria Linen Dress", "Robe en lin Aria", "فستان آريا الكتاني"), price: 189 },
      { name: t("Form Overshirt", "Surchemise Form", "قميص فورم الخارجي"), price: 145 },
      { name: t("Muse Wide Trousers", "Pantalon ample Muse", "بنطال موس الواسع"), price: 128 },
      { name: t("Cloud Merino Knit", "Pull mérinos Cloud", "سترة كلاود من الميرينو"), price: 155 },
      { name: t("Studio Silk Scarf", "Foulard en soie Studio", "وشاح ستوديو الحريري"), price: 74 },
      { name: t("Arc Structured Blazer", "Blazer structuré Arc", "سترة آرك الرسمية"), price: 260 },
      {
        name: t("Everyday Rib Tee", "T-shirt côtelé Everyday", "تيشيرت إفريداي المضلع"),
        price: 48,
      },
      { name: t("Lune Pleated Skirt", "Jupe plissée Lune", "تنورة لون المكشكشة"), price: 138 },
    ],
    detail: t(
      "Cut for an easy silhouette in a soft, considered fabric. Finished with precise seams and designed for repeat wear.",
      "Une coupe fluide dans une matière douce et choisie avec soin. Des finitions précises, pensées pour être portées souvent.",
      "قصة مريحة من قماش ناعم ومختار بعناية، مع خياطة دقيقة وتصميم مناسب للاستخدام المتكرر.",
    ),
    hero: {
      title: t("Wear your own point of view.", "Affirmez votre style.", "ارتدِ ما يعبّر عنك."),
      subtitle: t(
        "Considered silhouettes, tactile fabrics, and small runs made to live beyond the season.",
        "Des silhouettes étudiées, des matières tactiles et de petites séries qui traversent les saisons.",
        "قصّات مدروسة وأقمشة مميزة وإصدارات محدودة تتجاوز المواسم.",
      ),
      cta: t("Explore the collection", "Découvrir la collection", "اكتشف المجموعة"),
      announcement: t(
        "Complimentary shipping on orders over 200",
        "Livraison offerte dès 200 d’achat",
        "شحن مجاني للطلبات فوق 200",
      ),
    },
  },
  "perfume-beauty": {
    label: t("Perfume & beauty", "Parfum & beauté", "العطور والجمال"),
    categories: [
      "Eau de parfum|Eaux de parfum|ماء عطر",
      "Home scent|Parfums d’intérieur|عطور المنزل",
      "Body care|Soins du corps|العناية بالجسم",
      "Skincare|Soins visage|العناية بالبشرة",
      "Discovery sets|Coffrets découverte|مجموعات تجريبية",
      "Gifts|Cadeaux|هدايا",
    ].map((x) => {
      const [en = "", fr = "", ar = ""] = x.split("|");
      return t(en, fr, ar);
    }),
    products: [
      { name: t("Oud Royal 50ml", "Oud Royal 50ml", "عود رويال 50 مل"), price: 220 },
      { name: t("Neroli Veil", "Voile de Néroli", "غشاء النيرولي"), price: 145 },
      { name: t("Amber No. 08", "Ambre N° 08", "عنبر رقم 08"), price: 175 },
      { name: t("Rose Minérale", "Rose Minérale", "ورد مينيرال"), price: 165 },
      { name: t("Santal Skin Musk", "Musc Peau de Santal", "مسك الصندل"), price: 155 },
      { name: t("Cedar Atlas Candle", "Bougie Cèdre de l’Atlas", "شمعة أرز الأطلس"), price: 68 },
      { name: t("Orange Blossom Oil", "Huile de Fleur d’Oranger", "زيت زهر البرتقال"), price: 82 },
      { name: t("The Discovery Ritual", "Le Rituel Découverte", "طقس الاكتشاف"), price: 58 },
    ],
    detail: t(
      "A layered composition with a bright opening, an expressive heart and a soft, lasting trail. Blended and bottled in small batches.",
      "Une composition en couches, à l’ouverture lumineuse, au cœur expressif et au sillage délicat. Mélangé et embouteillé en petites séries.",
      "تركيبة متعددة الطبقات بافتتاحية مشرقة وقلب معبّر وأثر ناعم يدوم. تم مزجها وتعبئتها على دفعات صغيرة.",
    ),
    hero: {
      title: t(
        "A scent only you could wear.",
        "Un parfum qui ne ressemble qu’à vous.",
        "عطر يشبهك وحدك.",
      ),
      subtitle: t(
        "Rare botanicals and resonant woods, composed in small batches with a unmistakable signature.",
        "Botaniques rares et bois profonds, composés en petites séries avec une signature inoubliable.",
        "نباتات نادرة وأخشاب عميقة، مركبة على دفعات صغيرة بلمسة لا تُنسى.",
      ),
      cta: t("Find your signature", "Trouver ma signature", "اكتشف عطرك"),
      announcement: t(
        "Two fragrance samples with every order",
        "Deux échantillons offerts avec chaque commande",
        "عينتان من العطور مع كل طلب",
      ),
    },
  },
  electronics: {
    label: t("Electronics", "Électronique", "الإلكترونيات"),
    categories: [
      "Audio|Audio|الصوتيات",
      "Wearables|Objets connectés|الأجهزة القابلة للارتداء",
      "Mobile|Mobile|الهواتف",
      "Workspace|Espace de travail|مساحة العمل",
      "Smart home|Maison connectée|المنزل الذكي",
      "Accessories|Accessoires|إكسسوارات",
    ].map((x) => {
      const [en = "", fr = "", ar = ""] = x.split("|");
      return t(en, fr, ar);
    }),
    products: [
      { name: t("Pulse One Headphones", "Casque Pulse One", "سماعات بالس وان"), price: 349 },
      { name: t("Orbit Mini Speaker", "Enceinte Orbit Mini", "مكبر أوربت ميني"), price: 129 },
      { name: t("Focus S Smartwatch", "Montre Focus S", "ساعة فوكاس إس"), price: 289 },
      { name: t("Nimbus Phone X2", "Téléphone Nimbus X2", "هاتف نيمبوس إكس2"), price: 899 },
      { name: t("Arc Mechanical Keys", "Clavier mécanique Arc", "لوحة مفاتيح آرك"), price: 159 },
      { name: t("Halo Charge Dock", "Station Halo Charge", "قاعدة هالو للشحن"), price: 89 },
      {
        name: t("Beam Portable Projector", "Projecteur portable Beam", "جهاز العرض بيم"),
        price: 549,
      },
      { name: t("Quiet ANC Earbuds", "Écouteurs Quiet ANC", "سماعات كوايت"), price: 199 },
    ],
    detail: t(
      "Thoughtful performance in a refined, durable body. Includes a two-year limited warranty and USB-C fast charging.",
      "Des performances réfléchies dans un boîtier raffiné et durable. Garantie limitée de deux ans et charge rapide USB-C incluses.",
      "أداء مدروس في هيكل متين وأنيق، مع ضمان محدود لسنتين وشحن سريع عبر USB-C.",
    ),
    hero: {
      title: t(
        "Less noise. More possibility.",
        "Moins de bruit. Plus de possibilités.",
        "ضجيج أقل. إمكانات أكثر.",
      ),
      subtitle: t(
        "Beautifully capable technology, selected to make your everyday simpler and more focused.",
        "Une technologie performante et élégante, choisie pour simplifier votre quotidien.",
        "تقنية أنيقة وعملية مختارة لتجعل يومك أبسط وأكثر تركيزاً.",
      ),
      cta: t("Shop the edit", "Voir la sélection", "تسوق المجموعة"),
      announcement: t(
        "Free express delivery and 30-day returns",
        "Livraison express offerte et retours sous 30 jours",
        "توصيل سريع مجاني وإرجاع خلال 30 يوماً",
      ),
    },
  },
  "food-grocery": {
    label: t("Food & grocery", "Épicerie & gourmet", "الأغذية والبقالة"),
    categories: [
      "Pantry|Placard|المؤونة",
      "Oils & honey|Huiles & miels|الزيوت والعسل",
      "Coffee & tea|Café & thé|القهوة والشاي",
      "Snacks|En-cas|الوجبات الخفيفة",
      "Spices|Épices|التوابل",
      "Gift boxes|Coffrets|علب الهدايا",
    ].map((x) => {
      const [en = "", fr = "", ar = ""] = x.split("|");
      return t(en, fr, ar);
    }),
    products: [
      {
        name: t("First Harvest Olive Oil", "Huile d’Olive Première Récolte", "زيت الزيتون الأول"),
        price: 42,
      },
      {
        name: t(
          "Wild Orange Blossom Honey",
          "Miel Sauvage de Fleur d’Oranger",
          "عسل زهر البرتقال البري",
        ),
        price: 28,
      },
      { name: t("Atlas Coffee Beans", "Grains de Café Atlas", "حبوب قهوة الأطلس"), price: 24 },
      {
        name: t("Seven Spice Ras el Hanout", "Ras el Hanout Sept Épices", "رأس الحانوت بسبع توابل"),
        price: 16,
      },
      { name: t("Sea Salt Almonds", "Amandes au Sel de Mer", "لوز بملح البحر"), price: 19 },
      {
        name: t("Organic Deglet Nour Dates", "Dattes Deglet Nour Bio", "تمر دقلة نور العضوي"),
        price: 22,
      },
      {
        name: t("Mountain Mint Tea", "Thé à la Menthe de Montagne", "شاي النعناع الجبلي"),
        price: 18,
      },
      {
        name: t("The Pantry Gift Crate", "Le Coffret du Placard", "صندوق هدايا المؤونة"),
        price: 95,
      },
    ],
    detail: t(
      "Sourced from independent growers and packed at peak freshness. Full origin and harvest details appear on every label.",
      "Issu de producteurs indépendants et conditionné à maturité. L’origine et la récolte sont indiquées sur chaque étiquette.",
      "من مزارعين مستقلين ومعبأ في ذروة نضارته، مع بيانات المصدر والحصاد على كل عبوة.",
    ),
    hero: {
      title: t(
        "Good food starts with good soil.",
        "La bonne cuisine commence par une bonne terre.",
        "الطعام الجيد يبدأ من أرض جيدة.",
      ),
      subtitle: t(
        "Honest pantry staples from growers we know, delivered fresh to your kitchen.",
        "Des produits sincères de producteurs que nous connaissons, livrés frais dans votre cuisine.",
        "مكونات أصيلة من مزارعين نعرفهم، تصل طازجة إلى مطبخك.",
      ),
      cta: t("Fill your pantry", "Remplir mon placard", "املأ مخزونك"),
      announcement: t(
        "Fresh from this season’s harvest · Free delivery over 120",
        "De la récolte de saison · Livraison offerte dès 120",
        "من حصاد هذا الموسم · توصيل مجاني فوق 120",
      ),
    },
  },
  "home-decor": {
    label: t("Home & decor", "Maison & décoration", "المنزل والديكور"),
    categories: [
      "Vases|Vases|المزهريات",
      "Lighting|Luminaires|الإضاءة",
      "Textiles|Textiles|المنسوجات",
      "Tableware|Art de la table|أدوات المائدة",
      "Wall art|Décoration murale|ديكور الجدران",
      "Furniture|Mobilier|الأثاث",
    ].map((x) => {
      const [en = "", fr = "", ar = ""] = x.split("|");
      return t(en, fr, ar);
    }),
    products: [
      { name: t("Duna Sculpted Vase", "Vase Sculpté Duna", "مزهرية دونا"), price: 88 },
      { name: t("Halo Linen Pendant", "Suspension en Lin Halo", "مصباح هالو الكتاني"), price: 210 },
      { name: t("Terra Serving Bowl", "Saladier Terra", "وعاء تيرا"), price: 72 },
      { name: t("Nook Wool Cushion", "Coussin en Laine Nook", "وسادة نوك الصوفية"), price: 64 },
      { name: t("Forma Side Table", "Table d’Appoint Forma", "طاولة فورما الجانبية"), price: 340 },
      { name: t("Tide Stoneware Set", "Service en Grès Tide", "طقم تايد الخزفي"), price: 125 },
      { name: t("Sol Woven Throw", "Plaid Tissé Sol", "غطاء سول المنسوج"), price: 118 },
      { name: t("Arches Framed Print", "Affiche Encadrée Arches", "لوحة أقواس مؤطرة"), price: 96 },
    ],
    detail: t(
      "Made in a small workshop from honest materials. Natural variation in tone and texture makes every piece subtly unique.",
      "Fabriqué dans un petit atelier avec des matériaux sincères. Les variations naturelles rendent chaque pièce subtilement unique.",
      "صنع في ورشة صغيرة من مواد أصيلة، وتجعل الاختلافات الطبيعية في اللون والملمس كل قطعة فريدة.",
    ),
    hero: {
      title: t(
        "Make room for a life well lived.",
        "Faites place à une vie bien vécue.",
        "افسح مجالاً لحياة جميلة.",
      ),
      subtitle: t(
        "Tactile objects and quiet forms, made by small workshops to bring character to your everyday.",
        "Objets tactiles et formes paisibles, fabriqués par de petits ateliers pour habiller votre quotidien.",
        "قطع ملموسة وأشكال هادئة من ورش صغيرة تضيف شخصية ليومك.",
      ),
      cta: t("Explore the collection", "Découvrir la collection", "اكتشف المجموعة"),
      announcement: t(
        "Handmade in small batches · Easy 14-day returns",
        "Fait main en petites séries · Retours faciles sous 14 jours",
        "صناعة يدوية بدفعات صغيرة · إرجاع سهل خلال 14 يوماً",
      ),
    },
  },
  jewelry: {
    label: t("Jewelry", "Bijoux", "المجوهرات"),
    categories: [
      "Rings|Bagues|خواتم",
      "Necklaces|Colliers|قلائد",
      "Earrings|Boucles d’oreilles|أقراط",
      "Bracelets|Bracelets|أساور",
      "Bridal|Mariage|الزفاف",
      "Gifts|Cadeaux|هدايا",
    ].map((x) => {
      const [en = "", fr = "", ar = ""] = x.split("|");
      return t(en, fr, ar);
    }),
    products: [
      { name: t("Celeste Signet Ring", "Chevalière Céleste", "خاتم سيليست"), price: 320 },
      { name: t("Luna Drop Necklace", "Collier Goutte Luna", "قلادة لونا"), price: 280 },
      { name: t("Aya Pearl Studs", "Clous de Perles Aya", "أقراط آية اللؤلؤية"), price: 190 },
      { name: t("Vermeil Rope Bracelet", "Bracelet Corde en Vermeil", "سوار فيرميل"), price: 240 },
      { name: t("Solstice Band", "Alliance Solstice", "خاتم سولستيس"), price: 350 },
      {
        name: t("North Star Pendant", "Pendentif Étoile du Nord", "قلادة نجمة الشمال"),
        price: 295,
      },
      { name: t("Duo Sculpted Hoops", "Créoles Sculptées Duo", "أقراط ديو الدائرية"), price: 175 },
      { name: t("Heirloom Gift Set", "Coffret Héritage", "طقم الإرث"), price: 520 },
    ],
    detail: t(
      "Hand-finished in recycled sterling silver with a thick 18k gold vermeil finish. Presented in a linen-lined keepsake box.",
      "Finition main en argent sterling recyclé et vermeil or 18 carats épais. Présenté dans un écrin doublé de lin.",
      "صقل يدوي من الفضة الإسترلينية المعاد تدويرها مع طلاء ذهبي عيار 18، في علبة مبطنة بالكتان.",
    ),
    hero: {
      title: t(
        "Small objects. Lasting meaning.",
        "Petits objets. Souvenirs éternels.",
        "قطع صغيرة. معانٍ تدوم.",
      ),
      subtitle: t(
        "Modern heirlooms shaped by hand in recycled metals and quietly luminous stones.",
        "Bijoux héritage façonnés à la main en métaux recyclés et pierres délicatement lumineuses.",
        "مجوهرات عصرية مصنوعة يدوياً من معادن معاد تدويرها وأحجار مضيئة بهدوء.",
      ),
      cta: t("Discover the pieces", "Découvrir les bijoux", "اكتشف القطع"),
      announcement: t(
        "Complimentary gift wrapping and insured delivery",
        "Emballage cadeau et livraison assurée offerts",
        "تغليف هدايا وتوصيل مؤمن مجاناً",
      ),
    },
  },
  sports: {
    label: t("Sports & outdoors", "Sport & plein air", "الرياضة والهواء الطلق"),
    categories: [
      "Training|Entraînement|التدريب",
      "Running|Course|الجري",
      "Yoga|Yoga|اليوغا",
      "Outdoor|Outdoor|الهواء الطلق",
      "Recovery|Récupération|الاستشفاء",
      "Accessories|Accessoires|إكسسوارات",
    ].map((x) => {
      const [en = "", fr = "", ar = ""] = x.split("|");
      return t(en, fr, ar);
    }),
    products: [
      { name: t("Tempo Trail Runner", "Chaussure Tempo Trail", "حذاء تيمبو تريل"), price: 210 },
      { name: t("Core Flex Training Shoe", "Chaussure Core Flex", "حذاء كور فليكس"), price: 180 },
      { name: t("Ground Pro Yoga Mat", "Tapis Ground Pro", "سجادة جراوند برو"), price: 95 },
      { name: t("Summit 18L Pack", "Sac Summit 18L", "حقيبة ساميت 18 لتر"), price: 145 },
      {
        name: t("Flow Insulated Bottle", "Gourde Isotherme Flow", "قارورة فلو الحرارية"),
        price: 45,
      },
      { name: t("Form Resistance Kit", "Kit de Résistance Form", "طقم فورم للمقاومة"), price: 65 },
      {
        name: t("Recover Massage Roller", "Rouleau de Massage Recover", "أسطوانة ريكافر"),
        price: 58,
      },
      {
        name: t("Motion Training Set", "Ensemble Motion Training", "طقم موشن للتدريب"),
        price: 135,
      },
    ],
    detail: t(
      "Tested through long sessions and changing conditions. Breathable, durable and designed to move without distraction.",
      "Testé pendant de longues sessions et dans des conditions changeantes. Respirant, durable et conçu pour bouger librement.",
      "تم اختباره في جلسات طويلة وظروف متغيرة، بتصميم متين وجيد التهوية يمنحك حرية الحركة.",
    ),
    hero: {
      title: t(
        "Built for your next move.",
        "Pensé pour votre prochain mouvement.",
        "مصمم لخطوتك القادمة.",
      ),
      subtitle: t(
        "Dependable equipment for early starts, long miles and the work nobody sees.",
        "Équipement fiable pour les départs matinaux, les longues distances et les efforts invisibles.",
        "معدات موثوقة للبدايات المبكرة والمسافات الطويلة والجهد الذي لا يراه أحد.",
      ),
      cta: t("Gear up", "S’équiper", "جهز نفسك"),
      announcement: t(
        "Free exchanges for 30 days · Built to go further",
        "Échanges offerts 30 jours · Conçu pour aller plus loin",
        "استبدال مجاني لمدة 30 يوماً · مصمم لتذهب أبعد",
      ),
    },
  },
  "books-stationery": {
    label: t("Books & stationery", "Livres & papeterie", "الكتب والقرطاسية"),
    categories: [
      "Notebooks|Carnets|دفاتر",
      "Writing|Écriture|الكتابة",
      "Art supplies|Fournitures d’art|مستلزمات فنية",
      "Desk objects|Objets de bureau|أدوات المكتب",
      "Books|Livres|كتب",
      "Gift sets|Coffrets|أطقم هدايا",
    ].map((x) => {
      const [en = "", fr = "", ar = ""] = x.split("|");
      return t(en, fr, ar);
    }),
    products: [
      {
        name: t("Field Notes Linen Journal", "Carnet en Lin Field Notes", "دفتر فيلد نوتس"),
        price: 38,
      },
      { name: t("Studio Fountain Pen", "Stylo Plume Studio", "قلم ستوديو الحبر"), price: 110 },
      {
        name: t("Daily Practice Planner", "Agenda Daily Practice", "مخطط الممارسة اليومية"),
        price: 46,
      },
      { name: t("Pigment Watercolor Set", "Set Aquarelle Pigment", "طقم ألوان بيغمنت"), price: 72 },
      { name: t("The Creative Mind", "L’Esprit Créatif", "العقل المبدع"), price: 34 },
      { name: t("Architect Desk Tray", "Vide-poche Architect", "صينية آركيتكت"), price: 58 },
      {
        name: t("Washi Geometry Collection", "Collection Washi Geometry", "مجموعة واشي الهندسية"),
        price: 25,
      },
      { name: t("Maker’s Gift Box", "Coffret du Créateur", "صندوق المبدع"), price: 98 },
    ],
    detail: t(
      "Chosen for beautiful materials and everyday usefulness. Paper is acid-free and responsibly sourced from managed forests.",
      "Choisi pour ses belles matières et son utilité quotidienne. Papier sans acide issu de forêts gérées durablement.",
      "مختار لجودة مواده وفائدته اليومية، بورق خالٍ من الأحماض ومن مصادر مسؤولة.",
    ),
    hero: {
      title: t(
        "Ideas deserve a beautiful beginning.",
        "Les idées méritent un beau départ.",
        "الأفكار تستحق بداية جميلة.",
      ),
      subtitle: t(
        "Tools for notes, sketches and plans — selected for people who still love putting pen to paper.",
        "Des outils pour les notes, croquis et projets — pour celles et ceux qui aiment encore écrire.",
        "أدوات للملاحظات والرسوم والخطط، لمن ما زالوا يحبون الكتابة على الورق.",
      ),
      cta: t("Open your notebook", "Ouvrir mon carnet", "افتح دفترك"),
      announcement: t(
        "Free bookmark with every book · Plastic-free packaging",
        "Un marque-page offert par livre · Emballage sans plastique",
        "علامة مرجعية مجانية مع كل كتاب · تغليف بلا بلاستيك",
      ),
    },
  },
  "kids-toys": {
    label: t("Kids & toys", "Enfants & jouets", "الأطفال والألعاب"),
    categories: [
      "Wooden toys|Jouets en bois|ألعاب خشبية",
      "Soft friends|Doudous|ألعاب قماشية",
      "Creative play|Jeux créatifs|ألعاب إبداعية",
      "Learning|Apprentissage|التعلم",
      "Outdoor|Plein air|الهواء الطلق",
      "Gifts|Cadeaux|هدايا",
    ].map((x) => {
      const [en = "", fr = "", ar = ""] = x.split("|");
      return t(en, fr, ar);
    }),
    products: [
      { name: t("Milo Wooden Train", "Train en Bois Milo", "قطار ميلو الخشبي"), price: 68 },
      { name: t("Pip the Sleepy Bear", "Pip l’Ours Rêveur", "الدب بيب الحالم"), price: 52 },
      { name: t("Rainbow Building Blocks", "Blocs Arc-en-ciel", "مكعبات قوس قزح"), price: 74 },
      {
        name: t("Little Explorer Kit", "Kit du Petit Explorateur", "عدة المستكشف الصغير"),
        price: 60,
      },
      { name: t("Mini Maker Clay Set", "Set d’Argile Mini Maker", "طقم طين ميني ميكر"), price: 42 },
      {
        name: t("Counting Garden Game", "Jeu du Jardin des Nombres", "لعبة حديقة الأرقام"),
        price: 48,
      },
      { name: t("Zoom Balance Bike", "Draisienne Zoom", "دراجة زوم للتوازن"), price: 155 },
      {
        name: t("Storytime Gift Basket", "Panier Cadeau Histoires", "سلة هدايا القصص"),
        price: 105,
      },
    ],
    detail: t(
      "Made for curious hands with child-safe finishes and durable materials. Designed for open-ended play and easy cleaning.",
      "Conçu pour les mains curieuses avec des finitions sûres et des matériaux durables. Pour un jeu libre et un nettoyage facile.",
      "مصنوع للأيدي الصغيرة الفضولية بمواد آمنة ومتينة، للعب الحر والتنظيف السهل.",
    ),
    hero: {
      title: t(
        "Big wonder for little people.",
        "De grandes merveilles pour les petits.",
        "دهشة كبيرة للصغار.",
      ),
      subtitle: t(
        "Playthings chosen for curiosity, imagination and the kind of fun that lasts beyond the box.",
        "Des jouets pour la curiosité, l’imagination et un plaisir qui dure bien après l’ouverture.",
        "ألعاب مختارة للفضول والخيال ومرح يدوم طويلاً.",
      ),
      cta: t("Let’s play", "À vous de jouer", "هيّا نلعب"),
      announcement: t(
        "Gift wrapping included · Safety tested with care",
        "Emballage cadeau inclus · Sécurité testée avec soin",
        "تغليف الهدايا مشمول · مختبرة بعناية للسلامة",
      ),
    },
  },
  general: {
    label: t("General store", "Boutique générale", "متجر عام"),
    categories: [
      "New arrivals|Nouveautés|وصل حديثاً",
      "Best sellers|Meilleures ventes|الأكثر مبيعاً",
      "Home|Maison|المنزل",
      "Lifestyle|Style de vie|نمط الحياة",
      "Accessories|Accessoires|إكسسوارات",
      "Gifts|Cadeaux|هدايا",
    ].map((x) => {
      const [en = "", fr = "", ar = ""] = x.split("|");
      return t(en, fr, ar);
    }),
    products: [
      { name: t("The Everyday Tote", "Le Tote Everyday", "حقيبة إفريداي"), price: 65 },
      { name: t("Sunday Ceramic Mug", "Mug en Céramique Sunday", "كوب سانداي الخزفي"), price: 32 },
      {
        name: t("Wander Travel Pouch", "Pochette de Voyage Wander", "حقيبة واندر للسفر"),
        price: 48,
      },
      { name: t("Soft Focus Candle", "Bougie Soft Focus", "شمعة سوفت فوكاس"), price: 38 },
      { name: t("Good Day Cap", "Casquette Good Day", "قبعة غود داي"), price: 35 },
      {
        name: t("Slow Morning Tea Set", "Set de Thé Slow Morning", "طقم شاي الصباح الهادئ"),
        price: 88,
      },
      { name: t("Utility Pocket Notebook", "Carnet de Poche Utility", "دفتر يوتيليتي"), price: 22 },
      {
        name: t("Thoughtful Things Box", "Boîte Thoughtful Things", "صندوق الأشياء الجميلة"),
        price: 110,
      },
    ],
    detail: t(
      "A useful, well-made object selected to bring a little more ease and character to daily rituals.",
      "Un objet utile et bien fabriqué, choisi pour apporter facilité et caractère aux rituels du quotidien.",
      "قطعة عملية ومصنوعة بعناية لتضيف سهولة وتميزاً إلى تفاصيل يومك.",
    ),
    hero: {
      title: t(
        "Useful things, thoughtfully chosen.",
        "Des objets utiles, choisis avec soin.",
        "أشياء مفيدة مختارة بعناية.",
      ),
      subtitle: t(
        "A rotating edit of well-made goods for slower mornings, lighter journeys and considered gifts.",
        "Une sélection d’objets bien faits pour les matins doux, les voyages légers et les cadeaux attentionnés.",
        "مجموعة متجددة من المنتجات الجيدة لصباح هادئ وسفر خفيف وهدايا مدروسة.",
      ),
      cta: t("Discover something good", "Découvrir la sélection", "اكتشف شيئاً جميلاً"),
      announcement: t(
        "New finds every Friday · Free delivery over 100",
        "Nouveautés chaque vendredi · Livraison offerte dès 100",
        "اكتشافات جديدة كل جمعة · توصيل مجاني فوق 100",
      ),
    },
  },
};

const editions = [
  t("Signature", "Signature", "سيغنتشر"),
  t("Essential", "Essentiel", "أساسي"),
  t("Limited", "Édition limitée", "إصدار محدود"),
];
const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, "-")
    .replace(/^-|-$/g, "");

interface RealItem {
  title: string;
  description: string;
  price: number;
  rating: number;
  brand: string;
  images: string[];
}
interface RealGroup {
  id: string;
  name: LocalText;
  items: RealItem[];
}
/**
 * The real-photo catalog (140 KB) is not part of the main bundle. In API mode the server owns it
 * (`GET /reference/catalog-seed`); only the offline mode loads this file, on demand, before it builds a store.
 * Until it is loaded the generic seeds below are used.
 */
let realCatalog: Partial<Record<BusinessType, RealGroup[]>> = {};
let realCatalogLoad: Promise<void> | null = null;
export function loadRealCatalog(): Promise<void> {
  realCatalogLoad ??= import("./realCatalog.json").then((m) => {
    realCatalog = m.default as unknown as Partial<Record<BusinessType, RealGroup[]>>;
  });
  return realCatalogLoad;
}

function variantsFor(type: BusinessType, language: Language) {
  return type === "fashion"
    ? [
        {
          id: "size",
          name: language === "fr" ? "Taille" : language === "ar" ? "المقاس" : "Size",
          options: ["XS", "S", "M", "L", "XL"],
        },
        {
          id: "color",
          name: language === "fr" ? "Couleur" : language === "ar" ? "اللون" : "Color",
          options: ["Natural", "Ink", "Clay"],
        },
      ]
    : [
        {
          id: "option",
          name: language === "fr" ? "Option" : language === "ar" ? "الخيار" : "Option",
          options: ["Classic", "Gift wrapped"],
        },
      ];
}

/** Real products with real photos (see scripts/build-real-catalog.mjs). */
function generateRealCatalog(
  type: BusinessType,
  language: Language,
  seed: number,
  count: number,
  colors: [string, string, string],
) {
  const groups = realCatalog[type] ?? [];
  const data = catalogSeeds[type];
  const random = mulberry32(seed);
  const categories: Category[] = groups.map((g, index) => ({
    id: `cat-${index + 1}`,
    slug: slugify(g.name.en),
    name: g.name[language],
    description: data.detail[language],
    art: { kind: type, variant: index, view: 0, colors, src: g.items[0]?.images[0] },
  }));
  const picked: { item: RealItem; gi: number; lap: number }[] = [];
  const longest = Math.max(...groups.map((g) => g.items.length));
  for (let lap = 0; picked.length < count && lap < 4; lap += 1) {
    for (let r = 0; r < longest && picked.length < count; r += 1) {
      for (let gi = 0; gi < groups.length && picked.length < count; gi += 1) {
        const item = groups[gi]!.items[r];
        if (item) picked.push({ item, gi, lap });
      }
    }
  }
  const products: Product[] = picked.map(({ item, gi, lap }, index) => {
    const title =
      lap === 0 ? item.title : `${item.title} · ${editions[lap % editions.length]![language]}`;
    const price = Math.round(item.price * (1 + lap * 0.08) * 100) / 100;
    const images: ArtDescriptor[] = item.images.map((src, view) => ({
      kind: type,
      variant: index % 6,
      view,
      colors,
      src,
    }));
    while (images.length < 3) images.push({ ...images[0]!, view: images.length });
    const desc = language === "en" ? item.description : `${title}. ${data.detail[language]}`;
    return {
      id: `prod-${index + 1}`,
      slug: `${slugify(item.title)}-${index + 1}`,
      title,
      description: desc,
      price,
      compareAtPrice: index % 5 === 0 ? Math.round(price * 1.2) : null,
      stock: 4 + Math.floor(random() * 32),
      sku: `${type.slice(0, 3).toUpperCase()}-${String(index + 1).padStart(3, "0")}`,
      categoryId: categories[gi]!.id,
      images,
      tags: index % 3 === 0 ? ["new", "bestseller"] : ["bestseller"],
      rating: Math.min(5, Math.max(4, Math.round(item.rating * 10) / 10)),
      reviewCount: 8 + Math.floor(random() * 180),
      variants: variantsFor(type, language),
      status: "active",
      seoTitle: title,
      seoDescription: item.description.slice(0, 150),
    };
  });
  return { categories, products };
}

export function generateCatalog(
  type: BusinessType,
  language: Language,
  seed: number,
  count = 16,
  colors: [string, string, string] = ["#222222", "#cccccc", "#eeeeee"],
) {
  if (realCatalog[type]?.length) return generateRealCatalog(type, language, seed, count, colors);
  const data = catalogSeeds[type];
  const random = mulberry32(seed);
  const categories: Category[] = data.categories.map((name, index) => {
    const art: ArtDescriptor = { kind: type, variant: index, view: 0, colors };
    return {
      id: `cat-${index + 1}`,
      slug: slugify(name.en),
      name: name[language],
      description: data.detail[language],
      art,
    };
  });
  const products: Product[] = Array.from({ length: count }, (_, index) => {
    const base = data.products[index % data.products.length] ?? data.products[0]!;
    const edition = editions[Math.floor(index / data.products.length)] ?? editions[0]!;
    const category = categories[index % categories.length] ?? categories[0]!;
    const title =
      index < data.products.length
        ? base.name[language]
        : `${base.name[language]} · ${edition[language]}`;
    const art: ArtDescriptor = { kind: type, variant: index % 6, view: 0, colors };
    const artAngle: ArtDescriptor = { ...art, view: 1 };
    const artDetail: ArtDescriptor = { ...art, view: 2 };
    const price =
      Math.round(
        (base.price + Math.floor(index / data.products.length) * 14 + random() * 8) * 100,
      ) / 100;
    return {
      id: `prod-${index + 1}`,
      slug: `${slugify(base.name.en)}-${index + 1}`,
      title,
      description: `${base.name[language]}. ${data.detail[language]}`,
      price,
      compareAtPrice: index % 5 === 0 ? Math.round(price * 1.2) : null,
      stock: 4 + Math.floor(random() * 32),
      sku: `${type.slice(0, 3).toUpperCase()}-${String(index + 1).padStart(3, "0")}`,
      categoryId: category.id,
      images: [art, artAngle, artDetail],
      tags: index % 3 === 0 ? ["new", "bestseller"] : ["bestseller"],
      rating: Math.round((4.4 + random() * 0.6) * 10) / 10,
      reviewCount: 8 + Math.floor(random() * 180),
      variants:
        type === "fashion"
          ? [
              {
                id: "size",
                name: language === "fr" ? "Taille" : language === "ar" ? "المقاس" : "Size",
                options: ["XS", "S", "M", "L", "XL"],
              },
              {
                id: "color",
                name: language === "fr" ? "Couleur" : language === "ar" ? "اللون" : "Color",
                options: ["Natural", "Ink", "Clay"],
              },
            ]
          : [
              {
                id: "option",
                name: language === "fr" ? "Option" : language === "ar" ? "الخيار" : "Option",
                options: ["Classic", "Gift wrapped"],
              },
            ],
      status: "active",
      seoTitle: title,
      seoDescription: data.detail[language],
    };
  });
  return { categories, products };
}

export const businessTypes = Object.entries(catalogSeeds).map(([id, value]) => ({
  id: id as BusinessType,
  label: value.label,
}));
export const heroDefaults = (type: BusinessType, language: Language) => ({
  heroTitle: catalogSeeds[type].hero.title[language],
  heroSubtitle: catalogSeeds[type].hero.subtitle[language],
  heroCta: catalogSeeds[type].hero.cta[language],
  announcement: catalogSeeds[type].hero.announcement[language],
});

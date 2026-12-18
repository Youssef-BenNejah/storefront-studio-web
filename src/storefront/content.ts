import type { Language, Store } from "@/types/store";
import { l3 } from "./strings";

export interface Testimonial {
  name: string;
  text: string;
  city: string;
  rating: number;
}
export interface Faq {
  q: string;
  a: string;
}

const people: [string, string][] = [
  ["Yasmine B.", "Tunis"],
  ["Adam M.", "Lyon"],
  ["Lina H.", "Casablanca"],
  ["Noah B.", "Paris"],
  ["Maya L.", "Dubai"],
  ["Sami T.", "Sfax"],
  ["Inès D.", "Marseille"],
  ["Omar K.", "Riyadh"],
];

export function testimonials(language: Language, name: string): Testimonial[] {
  const text: [string, string, string][] = [
    [
      `My order from ${name} arrived beautifully wrapped, exactly as pictured. I already ordered a second one as a gift.`,
      `Ma commande ${name} est arrivée joliment emballée, exactement comme sur les photos. J’en ai déjà recommandé un pour offrir.`,
      `وصل طلبي من ${name} بتغليف جميل تماماً كما في الصور. طلبت قطعة أخرى هدية.`,
    ],
    [
      "The quality is far beyond what I expected for the price. You can feel the care in every detail.",
      "La qualité dépasse largement mes attentes pour ce prix. On sent le soin dans chaque détail.",
      "الجودة تفوق توقعاتي بالنسبة للسعر. تشعر بالعناية في كل تفصيل.",
    ],
    [
      "Fast delivery, clear tracking and a team that actually answers messages. Rare and very appreciated.",
      "Livraison rapide, suivi clair et une équipe qui répond vraiment. Rare et très appréciable.",
      "توصيل سريع وتتبع واضح وفريق يرد فعلاً على الرسائل. أمر نادر ومقدّر.",
    ],
    [
      "I was unsure about ordering online, but exchanging a size took two messages. Painless.",
      "J’hésitais à commander en ligne, mais l’échange de taille s’est fait en deux messages. Zéro stress.",
      "ترددت في الشراء عبر الإنترنت لكن تبديل المقاس تم برسالتين فقط.",
    ],
    [
      "Everything feels considered, from the packaging to the little note inside. I’m a customer for life.",
      "Tout est pensé, de l’emballage au petit mot glissé dedans. Cliente pour la vie.",
      "كل شيء مدروس من التغليف إلى الرسالة الصغيرة. عميلة دائمة.",
    ],
    [
      "The colours are even better in person. It looks great and has held up perfectly after months.",
      "Les couleurs sont encore plus belles en vrai. Superbe et intact après des mois.",
      "الألوان أجمل في الواقع وما زال المنتج بحالة ممتازة بعد أشهر.",
    ],
    [
      "Easy checkout, honest descriptions and no surprises. This is how online shopping should feel.",
      "Paiement simple, descriptions honnêtes, aucune surprise. C’est ainsi que le shopping en ligne devrait être.",
      "دفع سهل ووصف صادق وبلا مفاجآت. هكذا يجب أن يكون التسوق.",
    ],
    [
      "Bought it as a gift and the recipient asked where it was from. That says everything.",
      "Acheté en cadeau, la personne m’a demandé où je l’avais trouvé. Ça dit tout.",
      "اشتريته هدية وسألني المستلم من أين. هذا يكفي.",
    ],
  ];
  return text.map((entry, i) => ({
    name: people[i]![0],
    city: people[i]![1],
    text: l3(language, ...entry),
    rating: i % 4 === 3 ? 4 : 5,
  }));
}

export function faqs(language: Language, name: string): Faq[] {
  const rows: [string, string, string, string, string, string][] = [
    [
      "How long does delivery take?",
      "Orders ship within 48 hours and usually arrive in 2 to 5 working days.",
      "Quel est le délai de livraison ?",
      "Les commandes partent sous 48 h et arrivent en général en 2 à 5 jours ouvrés.",
      "كم يستغرق التوصيل؟",
      "تُشحن الطلبات خلال 48 ساعة وتصل عادة خلال 2 إلى 5 أيام عمل.",
    ],
    [
      "Can I pay on delivery?",
      "Yes. Cash on delivery is available on most orders, along with card and bank transfer.",
      "Puis-je payer à la livraison ?",
      "Oui, le paiement à la livraison est disponible, ainsi que la carte et le virement.",
      "هل يمكن الدفع عند الاستلام؟",
      "نعم، الدفع عند الاستلام متاح إضافة إلى البطاقة والتحويل البنكي.",
    ],
    [
      "What is your return policy?",
      "Unused items can be returned within 14 days for a refund or an exchange.",
      "Quelle est votre politique de retour ?",
      "Les articles non utilisés peuvent être retournés sous 14 jours.",
      "ما هي سياسة الإرجاع؟",
      "يمكن إرجاع المنتجات غير المستخدمة خلال 14 يوماً.",
    ],
    [
      "How do I track my order?",
      "You receive a tracking number by email as soon as your parcel leaves us.",
      "Comment suivre ma commande ?",
      "Vous recevez un numéro de suivi par e-mail dès l’expédition.",
      "كيف أتتبع طلبي؟",
      "ستصلك رسالة برقم التتبع فور شحن الطرد.",
    ],
    [
      "Do you ship internationally?",
      "We ship to most countries. Delivery costs and times are shown at checkout.",
      "Livrez-vous à l’international ?",
      "Nous livrons dans la plupart des pays. Frais et délais sont affichés au paiement.",
      "هل تشحنون دولياً؟",
      "نشحن إلى معظم الدول وتظهر التكلفة والمدة عند الدفع.",
    ],
    [
      "Can I change my order after placing it?",
      "Message us within a few hours and we’ll gladly update it before it ships.",
      "Puis-je modifier ma commande ?",
      "Écrivez-nous dans les heures qui suivent, nous la modifierons avant l’expédition.",
      "هل يمكن تعديل الطلب؟",
      "راسلنا خلال ساعات وسنعدله قبل الشحن.",
    ],
    [
      `Is ${name} a real shop?`,
      `Yes, ${name} is run by a small team that packs every order by hand.`,
      `${name} est-elle une vraie boutique ?`,
      `Oui, ${name} est tenue par une petite équipe qui prépare chaque commande à la main.`,
      `هل ${name} متجر حقيقي؟`,
      `نعم، يديره فريق صغير يجهز كل طلب يدوياً.`,
    ],
    [
      "How do I contact you?",
      "Use the contact page or reply to any order email. We answer within one working day.",
      "Comment vous contacter ?",
      "Via la page contact ou en répondant à un e-mail de commande, sous un jour ouvré.",
      "كيف أتواصل معكم؟",
      "عبر صفحة الاتصال أو بالرد على أي رسالة طلب، خلال يوم عمل.",
    ],
  ];
  return rows.map((r) =>
    language === "fr"
      ? { q: r[2], a: r[3] }
      : language === "ar"
        ? { q: r[4], a: r[5] }
        : { q: r[0], a: r[1] },
  );
}

export function usps(language: Language) {
  return [
    {
      icon: "truck",
      title: l3(language, "Free delivery", "Livraison offerte", "توصيل مجاني"),
      text: l3(
        language,
        "On every order over the free-shipping threshold.",
        "Dès le seuil de livraison offerte.",
        "على الطلبات فوق حد الشحن المجاني.",
      ),
    },
    {
      icon: "refresh",
      title: l3(language, "14-day returns", "Retours sous 14 jours", "إرجاع خلال 14 يوماً"),
      text: l3(
        language,
        "Changed your mind? Returns are simple.",
        "Un doute ? Le retour est simple.",
        "غيّرت رأيك؟ الإرجاع بسيط.",
      ),
    },
    {
      icon: "shield",
      title: l3(language, "Secure checkout", "Paiement sécurisé", "دفع آمن"),
      text: l3(
        language,
        "Pay by card, transfer or on delivery.",
        "Carte, virement ou à la livraison.",
        "بطاقة أو تحويل أو عند الاستلام.",
      ),
    },
    {
      icon: "heart",
      title: l3(language, "Made with care", "Fait avec soin", "صُنع بعناية"),
      text: l3(
        language,
        "Every item checked by hand.",
        "Chaque article est contrôlé à la main.",
        "كل قطعة تُفحص يدوياً.",
      ),
    },
  ];
}

export function story(store: Store) {
  const { language, name, description } = store.identity;
  return {
    title: l3(language, `The story behind ${name}`, `L’histoire de ${name}`, `قصة ${name}`),
    text: description,
    more: l3(
      language,
      "We started small, with a simple idea: make fewer things, make them well, and look after the people who choose them. Today every order is still prepared by a small team who care about the details.",
      "Nous avons commencé petit, avec une idée simple : faire moins, mieux, et prendre soin de celles et ceux qui nous choisissent. Aujourd’hui encore, chaque commande est préparée par une petite équipe attentive aux détails.",
      "بدأنا صغاراً بفكرة بسيطة: نصنع أقل ونتقن أكثر ونهتم بمن يختارنا. حتى اليوم يجهز فريق صغير كل طلب باهتمام.",
    ),
    stats: [
      { n: "12k+", l: l3(language, "Happy customers", "Clients heureux", "عميل سعيد") },
      { n: "4.8", l: l3(language, "Average rating", "Note moyenne", "متوسط التقييم") },
      { n: "48h", l: l3(language, "Dispatch time", "Délai d’expédition", "مدة الشحن") },
      { n: "30+", l: l3(language, "Countries served", "Pays livrés", "دولة") },
    ],
    timeline: [
      {
        y: "2019",
        t: l3(
          language,
          "A small idea, a kitchen table.",
          "Une petite idée, une table de cuisine.",
          "فكرة صغيرة على طاولة المطبخ.",
        ),
      },
      {
        y: "2021",
        t: l3(
          language,
          "Our first studio opens its doors.",
          "Ouverture de notre premier atelier.",
          "افتتاح أول ورشة لنا.",
        ),
      },
      {
        y: "2023",
        t: l3(
          language,
          "Delivering to over thirty countries.",
          "Livraison dans plus de trente pays.",
          "نوصل إلى أكثر من ثلاثين دولة.",
        ),
      },
      {
        y: "2025",
        t: l3(
          language,
          "A new collection, designed with our customers.",
          "Une nouvelle collection, imaginée avec nos clients.",
          "مجموعة جديدة صممناها مع عملائنا.",
        ),
      },
    ],
  };
}

export const navLabels = (language: Language) => ({
  about: l3(language, "About", "À propos", "من نحن"),
  contact: l3(language, "Contact", "Contact", "اتصل بنا"),
  shipping: l3(language, "Shipping", "Livraison", "الشحن"),
  returns: l3(language, "Returns", "Retours", "الإرجاع"),
  privacy: l3(language, "Privacy", "Confidentialité", "الخصوصية"),
  terms: l3(language, "Terms", "Conditions", "الشروط"),
  faq: l3(language, "FAQ", "FAQ", "الأسئلة الشائعة"),
});

export const staticPageIds = [
  "about",
  "contact",
  "shipping",
  "returns",
  "privacy",
  "terms",
  "faq",
] as const;

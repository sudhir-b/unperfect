export type Chip = { label: string; kind: "question" | "action" };

export type Scenario = {
  id: string;
  storeName: string;
  product: {
    title: string;
    brand: string;
    price: number;
    compareAt: number;
    facts: string;
    benefits: string[];
  };
  host: {
    name: string;
    pronoun: "She" | "He";
    look: string;
    voice: string;
  };
  packshotPrompt: string;
  opening: { action: string; line: string };
  // Something the host keeps back for a viewer to ask about, so a typed question about it lands fresh.
  saveForViewers?: string;
  // Viewer questions written in advance, so a filmed take taps known words: every line after the
  // opening voices the next one, and its chip is up from the moment the last one was said.
  viewerAsks?: { label: string; kind: "question" | "action" }[];
};

export const BRAND = ";Unperfect";

export const CAMERA =
  "Vertical smartphone livestream shot on a front-facing phone camera propped at chest height, natural indoor light, slight handheld-free stillness, real-world textures, no on-screen graphics.";

export const scenarios: Scenario[] = [
  {
    id: "headphones",
    storeName: "Hushwave",
    product: {
      title: "Hushwave Noise Cancelling Wireless Headphones",
      brand: "Hushwave",
      price: 79.99,
      compareAt: 119,
      facts:
        "Over-ear wireless headphones in matte black with soft memory-foam ear cushions. Active noise cancelling with a transparency mode. 40 hours of battery; a 10-minute USB-C charge gives 5 hours. Fold flat into the included zip case. Bluetooth multipoint: connects to a phone and a laptop at once. $79.99 today, normally $119.",
      benefits: ["Active noise cancelling", "40-hour battery", "Folds flat", "Phone + laptop at once"],
    },
    host: {
      name: "Brooke",
      pronoun: "She",
      look: "A woman in her early thirties with a short platinum-blonde pixie cut, wearing a fitted charcoal grey long-sleeve top, stands behind a pale wooden table in a minimalist design shop, white walls with headphones and small speakers on floating shelves behind her.",
      voice: "She speaks with a natural American accent, quick and confident, like a tech creator going live.",
    },
    packshotPrompt:
      "Product photo of a pair of matte black over-ear wireless headphones with soft black ear cushions and a small embossed HUSHWAVE wordmark on the headband, on a plain soft off-white background, soft studio light, centered, square.",
    opening: {
      action: "She lifts the headphones off the table, holds them up beside her face and gives them a little turn toward the camera.",
      line: "Hey hey, welcome in! So these are the noise cancelling headphones I wear on every single flight and train ride, forty hours of battery, and they're on a really good deal right now.",
    },
  },
  {
    id: "toothpaste",
    storeName: "Calder & Co.",
    product: {
      title: "Calder & Co. Strong Mint Toothpaste, 3.8 oz",
      brand: "Calder & Co.",
      price: 5.49,
      compareAt: 6.99,
      facts:
        "Strong mint toothpaste in a slim sage-green tube with a cream label, 3.8 oz, about six weeks of brushing twice a day. Very minty: peppermint and spearmint oils for a strong cooling mint that lasts after brushing. Fluoride for cavity protection. Creamy paste. $5.49 today, normally $6.99.",
      benefits: ["Strong cooling mint", "Fluoride", "Peppermint + spearmint", "Lasts about six weeks"],
    },
    host: {
      name: "Hailey",
      pronoun: "She",
      look: "A woman in her late twenties with blonde hair pulled up in a high top knot, wearing a camel crewneck sweater, stands in an old-fashioned apothecary, dark wooden shelves of glass bottles and jars behind her.",
      voice: "She speaks with a natural American accent, bubbly and chatty, like a lifestyle creator going live.",
    },
    packshotPrompt:
      "Product photo of a slim sage-green toothpaste tube with a cream label reading CALDER & CO. in black serif capitals and 'Strong Mint Toothpaste' underneath, standing upright on its cap, on a plain soft off-white background, soft studio light, centered, square.",
    opening: {
      action: "She holds the toothpaste tube up beside her face, eyebrows raised like she is sharing a wild fact, then counts on her fingers.",
      line: "You guys, did you know you spend a whole day every year brushing your teeth? I did the math, two minutes twice a day, it blew my mind, so let's make it count.",
    },
    saveForViewers: "how minty it is (the peppermint and spearmint, the cooling)",
  },
  {
    id: "chilicrisp",
    storeName: "Red Lantern",
    product: {
      title: "Red Lantern Sichuan Chili Crisp, 6 oz jar",
      brand: "Red Lantern",
      price: 12.99,
      compareAt: 15,
      facts:
        "Sichuan chili crisp: crunchy fried garlic and shallots in chili oil with Sichuan peppercorn, which gives a tingly, numbing heat. Medium-hot. 6 oz glass jar with a black label and a red lid. Vegan. Great on eggs, noodles, dumplings, rice and even vanilla ice cream. Refrigerate after opening. $12.99 today, normally $15.",
      benefits: ["Tingly Sichuan pepper", "Crunchy garlic", "Vegan", "Spoon it on everything"],
    },
    host: {
      name: "Tessa",
      pronoun: "She",
      look: "A woman in her mid twenties with blonde hair in a messy top knot, wearing a white t-shirt under a red apron, stands in the aisle of an Asian grocery store, shelves of sauces and noodles behind her and red paper lanterns hanging above.",
      voice: "She speaks with a natural American accent, energetic and funny, like a food creator going live.",
    },
    packshotPrompt:
      "Product photo of a 6 oz glass jar of Sichuan chili crisp, dark red chili oil with crunchy flakes visible through the glass, a red screw lid and a black label reading RED LANTERN in white capitals and 'Sichuan Chili Crisp' underneath, on a plain soft off-white background, soft studio light, centered, square.",
    opening: {
      action: "She holds the jar up close to the camera, gives it a little shake so the crunchy bits move, and grins.",
      line: "Hi everybody, welcome in! This is the Sichuan chili crisp I put on literally everything, crunchy garlic, that tingly peppercorn heat, and it's on a deal today, so hang out with me.",
    },
  },
  {
    id: "matcha",
    storeName: "Mossbank",
    product: {
      title: "Mossbank Ceremonial Matcha, 40 g tin",
      brand: "Mossbank",
      price: 39.99,
      compareAt: 48,
      facts:
        "Ceremonial grade matcha: first-harvest, stone-ground green tea from Uji, Kyoto. 40 g tin, about 20 cups. Use one teaspoon (2 g) per cup and whisk with 70 ml (about 2.5 fl oz) of water at 175°F, not boiling. Smooth and grassy with sweet umami and very little bitterness; also great as a latte. $39.99 today, normally $48.",
      benefits: ["Ceremonial grade", "First harvest", "Uji, Kyoto", "About 20 cups"],
    },
    host: {
      name: "Claire",
      pronoun: "She",
      look: "A woman in her early thirties with platinum-blonde hair in a short vintage wavy bob, wearing a light blue button-up shirt under a black apron, stands in a bright tea shop, pale wooden shelves of tea tins and a cast iron kettle behind her.",
      voice: "She speaks with a natural American accent, calm and warm, like a cafe owner going live.",
    },
    packshotPrompt:
      "Product photo of a small matte white cylindrical tea tin with a pale green label reading MOSSBANK in dark green capitals and 'Ceremonial Matcha' underneath, on a plain soft off-white background, soft studio light, centered, square.",
    opening: {
      action: "She holds the matcha tin in both hands at chest height, turns the label toward the camera and smiles.",
      line: "Hi, welcome in! So this is the ceremonial matcha we whisk here every single morning, first harvest from Kyoto, really smooth, and it's on a really good deal today, so stick around.",
    },
    viewerAsks: [
      { label: "How much per cup?", kind: "question" },
      { label: "Does it taste bitter?", kind: "question" },
      { label: "Is it ceremonial grade?", kind: "question" },
      { label: "Show me the label", kind: "action" },
      { label: "Can I make a latte with it?", kind: "question" },
      { label: "Where is it from?", kind: "question" },
    ],
  },
];

export function lookFor(s: Scenario) {
  return `${CAMERA} ${s.host.look} ${s.host.voice}`;
}

export function directorPrompt(s: Scenario, action: string, line: string, opening = false) {
  const p = s.host.pronoun;
  const flow = opening
    ? `${p} starts talking straight away and doesn't pause until the end, saying to the camera:`
    : `${p} is already mid-sentence as the clip begins and talks without pausing right to the end, saying to the camera:`;
  return `${lookFor(s)} ${p} faces the camera the whole time, framed from the chest up, same hair and outfit throughout. ${action} ${flow} "${line}" Quiet room tone, no music.`;
}

export function getScenario(id: string) {
  return scenarios.find((s) => s.id === id);
}

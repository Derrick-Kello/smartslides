"use client";

import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";

const LOADING_WORDS = [
  "Accomplishing","Actioning","Actualizing","Architecting","Baking",
  "Beaming","Beboppin'","Befuddling","Billowing","Blanching",
  "Bloviating","Boogieing","Boondoggling","Booping","Bootstrapping",
  "Brewing","Bunning","Burrowing","Calculating","Canoodling",
  "Caramelizing","Cascading","Catapulting","Cerebrating","Channeling",
  "Choreographing","Churning","Clauding","Coalescing","Cogitating",
  "Combobulating","Composing","Computing","Concocting","Considering",
  "Contemplating","Cooking","Crafting","Creating","Crunching",
  "Crystallizing","Cultivating","Deciphering","Deliberating","Determining",
  "Dilly-dallying","Discombobulating","Doodling","Drizzling",
  "Elucidating","Embellishing","Enchanting","Envisioning",
  "Fermenting","Fiddle-faddling","Finagling","Flambéing",
  "Flibbertigibbeting","Flummoxing","Fluttering","Forging",
  "Frolicking","Gallivanting","Galloping","Garnishing","Generating",
  "Gesticulating","Germinating","Grooving","Harmonizing","Hashing",
  "Hatching","Hullaballooing","Hyperspacing","Ideating","Imagining",
  "Improvising","Incubating","Inferring","Infusing","Jitterbugging",
  "Julienning","Kneading","Leavening","Levitating","Lollygagging",
  "Manifesting","Marinating","Meandering","Metamorphosing",
  "Moonwalking","Moseying","Mulling","Musing","Nebulizing",
  "Noodling","Nucleating","Orbiting","Orchestrating","Osmosing",
  "Perambulating","Percolating","Philosophising","Photosynthesizing",
  "Pondering","Pontificating","Prestidigitating","Puzzling",
  "Quantumizing","Razzle-dazzling","Razzmatazzing","Recombobulating",
  "Reticulating","Ruminating","Sautéing","Scampering","Schlepping",
  "Shenaniganing","Shimmying","Simmering","Skedaddling",
  "Spelunking","Spinning","Sprouting","Sublimating","Swirling",
  "Synthesizing","Tempering","Thinking","Tinkering","Tomfoolering",
  "Topsy-turvying","Transfiguring","Transmuting","Undulating",
  "Unfurling","Unravelling","Vibing","Wandering","Warping",
  "Whatchamacalliting","Whirlpooling","Whisking","Wibbling",
  "Wrangling","Zesting","Zigzagging",
];

function getRandomWord() {
  return LOADING_WORDS[Math.floor(Math.random() * LOADING_WORDS.length)];
}

export function useRotatingWord() {
  const [word, setWord] = useState(getRandomWord);
  useEffect(() => {
    const interval = setInterval(() => setWord(getRandomWord()), 2000);
    return () => clearInterval(interval);
  }, []);
  return word;
}

export function FunLoader({ subtitle }: { subtitle?: string }) {
  const word = useRotatingWord();
  return (
    <div className="flex flex-col items-center justify-center py-20">
      <Loader2 className="w-8 h-8 text-primary animate-spin mb-4" />
      <p className="text-muted-foreground text-base font-medium">{word}...</p>
      {subtitle && (
        <p className="text-muted-foreground/60 text-sm mt-1">{subtitle}</p>
      )}
    </div>
  );
}

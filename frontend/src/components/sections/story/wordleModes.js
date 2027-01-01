/**
 * What the Wordle scene plays, and the 14 ways to play with the same pictures
 * as in the game itself.
 */

/** Between 0 and 1, and always the same for the same two numbers. */
export const chance = (a, b) => {
  const value = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

/** 2 is the right place, 1 the wrong place, 0 not in the word. */
export const GUESSES = [
  ["TRADE", "00002"],
  ["SLOPE", "21102"],
  ["SOLVE", "22222"],
];

/**
 * Pictures of 5 by 5 tiles: g the right place, y the wrong place, x not in the
 * word, a the AI, r the end of a run, and . for nothing.
 */
export const MODES = [
  { name: "Classic", rule: "The standard game", picture: "xxyxx yxxgx xggxx gggxg ggggg" },
  {
    name: "Versus AI",
    rule: "You and the machine chase the same word. Fewest guesses wins.",
    picture: "gx.xa gg.aa ggxaa gg.aa gx.xa",
    isWide: true,
  },
  { name: "Daily Challenge", rule: "One shared puzzle a day", picture: "yyyyy xxxxx xxgxx xxxxx xxxxx" },
  { name: "Endless", rule: "Keep solving until you lose", picture: "ggggg gxxxg gxyxg gxxxg ggggg" },
  { name: "Blitz", rule: "As many words as you can in time", picture: "..yy. .yy.. yyyy. ..yy. .yy.." },
  { name: "Time Attack", rule: "One word, your best time", picture: "yyyyy .yyy. ..y.. .ggg. ggggg" },
  { name: "Survival", rule: "Every win raises the difficulty", picture: "....g ...gx ..gxx .yxxx yxxxx" },
  { name: "Marathon", rule: "10 words back to back", picture: "ggggg ggggg ggyxx xxxxx xxxxx" },
  { name: "Sudden Death", rule: "One wrong guess ends the run", picture: "..... ..... ggrxx ..... ....." },
  { name: "Double Word", rule: "Two boards at once", picture: "gx.xy xg.yx gg.yy gg.xx gg.xx" },
  { name: "Triple Word", rule: "Three boards at once", picture: "x.x.y y.x.x g.y.x g.g.y g.g.g" },
  { name: "Quad Word", rule: "Four boards at once", picture: "gg.yx xg.yy ..... yx.gg xx.xg" },
  { name: "Reverse", rule: "You think of a word, the AI guesses", picture: "..a.. .aa.. aaaaa .aa.. ..a.." },
  { name: "Custom", rule: "Combine your own rules", picture: "gxxxx ..... xxxyx ..... xgxxx" },
];

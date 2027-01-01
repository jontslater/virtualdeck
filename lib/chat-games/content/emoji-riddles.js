'use strict';
const EMOJI_RIDDLES = [
  {
    "emojis": "🐝🍯",
    "answer": "busy bee",
    "answers": [
      "busy bee"
    ]
  },
  {
    "emojis": "🐱👜",
    "answer": "cat in the bag",
    "answers": [
      "cat in the bag",
      "let the cat out of the bag"
    ]
  },
  {
    "emojis": "❄️👤",
    "answer": "snowman",
    "answers": [
      "snowman",
      "snow man"
    ]
  },
  {
    "emojis": "🌞🌸",
    "answer": "sunflower",
    "answers": [
      "sunflower",
      "sun flower"
    ]
  },
  {
    "emojis": "🦆📼",
    "answer": "ducktales",
    "answers": [
      "duck tales",
      "ducktales"
    ]
  },
  {
    "emojis": "🎩🐇",
    "answer": "rabbit trick",
    "answers": [
      "pull a rabbit out of a hat"
    ]
  },
  {
    "emojis": "🍪🥛",
    "answer": "cookies and milk",
    "answers": [
      "cookies and milk",
      "milk and cookies"
    ]
  },
  {
    "emojis": "🌙💡",
    "answer": "night light",
    "answers": [
      "night light",
      "nightlight"
    ]
  },
  {
    "emojis": "🐸☔",
    "answer": "raining frogs",
    "answers": [
      "raining frogs"
    ]
  },
  {
    "emojis": "🍓🍰",
    "answer": "strawberry cake",
    "answers": [
      "strawberry cake"
    ]
  },
  {
    "emojis": "🧸🛏️",
    "answer": "teddy bear",
    "answers": [
      "teddy bear"
    ]
  },
  {
    "emojis": "🍋🚗",
    "answer": "lemon car",
    "answers": [
      "lemon"
    ]
  },
  {
    "emojis": "🧠🧊",
    "answer": "brain freeze",
    "answers": [
      "brain freeze"
    ]
  },
  {
    "emojis": "🍿🎬",
    "answer": "movie night",
    "answers": [
      "movie night"
    ]
  },
  {
    "emojis": "🧁🎉",
    "answer": "birthday cake",
    "answers": [
      "birthday cake"
    ]
  },
  {
    "emojis": "🧳✈️",
    "answer": "travel",
    "answers": [
      "travel",
      "vacation"
    ]
  },
  {
    "emojis": "🧦🔥",
    "answer": "warm socks",
    "answers": [
      "warm socks"
    ]
  },
  {
    "emojis": "🫧🛁",
    "answer": "bubble bath",
    "answers": [
      "bubble bath"
    ]
  },
  {
    "emojis": "🥞🍁",
    "answer": "pancakes",
    "answers": [
      "pancakes",
      "pancake"
    ]
  },
  {
    "emojis": "☕📖",
    "answer": "coffee book",
    "answers": [
      "coffee and a book"
    ]
  },
  {
    "emojis": "🦞🍲",
    "answer": "lobster bisque",
    "answers": [
      "lobster bisque"
    ]
  },
  {
    "emojis": "🥕🍰",
    "answer": "carrot cake",
    "answers": [
      "carrot cake"
    ]
  },
  {
    "emojis": "🌮🎉",
    "answer": "taco party",
    "answers": [
      "taco party"
    ]
  },
  {
    "emojis": "🍩☕",
    "answer": "donut coffee",
    "answers": [
      "donut and coffee"
    ]
  },
  {
    "emojis": "🐧❄️",
    "answer": "penguin",
    "answers": [
      "penguin"
    ]
  },
  {
    "emojis": "🦄🌈",
    "answer": "unicorn",
    "answers": [
      "unicorn"
    ]
  },
  {
    "emojis": "🦞🌊",
    "answer": "lobster sea",
    "answers": [
      "lobster"
    ]
  },
  {
    "emojis": "🧺🌳",
    "answer": "picnic",
    "answers": [
      "picnic"
    ]
  },
  {
    "emojis": "🧵🪡",
    "answer": "needle and thread",
    "answers": [
      "needle and thread"
    ]
  },
  {
    "emojis": "🧩🧠",
    "answer": "puzzle",
    "answers": [
      "puzzle"
    ]
  },
  {
    "emojis": "🕯️📖",
    "answer": "candle reading",
    "answers": [
      "candlelight reading"
    ]
  },
  {
    "emojis": "🧁🍓",
    "answer": "strawberry cupcake",
    "answers": [
      "strawberry cupcake"
    ]
  },
  {
    "emojis": "🧃📦",
    "answer": "juice box",
    "answers": [
      "juice box"
    ]
  },
  {
    "emojis": "🥪🎒",
    "answer": "lunchbox",
    "answers": [
      "lunch box",
      "lunchbox"
    ]
  },
  {
    "emojis": "🪁🌬️",
    "answer": "kite flying",
    "answers": [
      "kite"
    ]
  },
  {
    "emojis": "🛷❄️",
    "answer": "sledding",
    "answers": [
      "sledding",
      "sled"
    ]
  },
  {
    "emojis": "🎣🐟",
    "answer": "fishing",
    "answers": [
      "fishing",
      "gone fishing"
    ]
  },
  {
    "emojis": "🧗⛰️",
    "answer": "mountain climb",
    "answers": [
      "mountain climbing"
    ]
  },
  {
    "emojis": "🥾🌲",
    "answer": "hike",
    "answers": [
      "hike",
      "hiking"
    ]
  },
  {
    "emojis": "📷🌅",
    "answer": "sunrise photo",
    "answers": [
      "sunrise"
    ]
  },
  {
    "emojis": "🧹✨",
    "answer": "spring cleaning",
    "answers": [
      "spring cleaning"
    ]
  },
  {
    "emojis": "🧼🫧",
    "answer": "soap bubbles",
    "answers": [
      "bubbles"
    ]
  },
  {
    "emojis": "🧤🔥",
    "answer": "mittens",
    "answers": [
      "mittens",
      "warm mittens"
    ]
  },
  {
    "emojis": "🧣❄️",
    "answer": "scarf",
    "answers": [
      "scarf"
    ]
  },
  {
    "emojis": "🧢☀️",
    "answer": "sun hat",
    "answers": [
      "sun hat"
    ]
  },
  {
    "emojis": "🕶️😎",
    "answer": "sunglasses",
    "answers": [
      "sunglasses",
      "shades"
    ]
  },
  {
    "emojis": "🛶🌊",
    "answer": "canoe",
    "answers": [
      "canoe"
    ]
  },
  {
    "emojis": "🚲🍃",
    "answer": "bike ride",
    "answers": [
      "bike ride"
    ]
  },
  {
    "emojis": "🛹☀️",
    "answer": "skateboard",
    "answers": [
      "skateboard"
    ]
  },
  {
    "emojis": "🛼🎶",
    "answer": "roller skate",
    "answers": [
      "roller skates"
    ]
  },
  {
    "emojis": "🎻🎵",
    "answer": "violin",
    "answers": [
      "violin"
    ]
  },
  {
    "emojis": "🎹🎶",
    "answer": "piano",
    "answers": [
      "piano"
    ]
  },
  {
    "emojis": "🥁🔊",
    "answer": "drums",
    "answers": [
      "drums"
    ]
  },
  {
    "emojis": "🎤🌟",
    "answer": "sing",
    "answers": [
      "singing",
      "karaoke"
    ]
  },
  {
    "emojis": "🎨🖌️",
    "answer": "painting",
    "answers": [
      "painting",
      "art"
    ]
  },
  {
    "emojis": "🧶☕",
    "answer": "knit coffee",
    "answers": [
      "knitting"
    ]
  },
  {
    "emojis": "🪴🪟",
    "answer": "houseplant",
    "answers": [
      "houseplant",
      "plant"
    ]
  },
  {
    "emojis": "🐝🌻",
    "answer": "bee flower",
    "answers": [
      "busy as a bee"
    ]
  },
  {
    "emojis": "🐞🍃",
    "answer": "ladybug",
    "answers": [
      "ladybug",
      "lady bird"
    ]
  },
  {
    "emojis": "🐌🥬",
    "answer": "snail",
    "answers": [
      "snail"
    ]
  },
  {
    "emojis": "🐢🏁",
    "answer": "slow and steady",
    "answers": [
      "slow and steady"
    ]
  },
  {
    "emojis": "🐇⏱️",
    "answer": "quick rabbit",
    "answers": [
      "quick as a rabbit"
    ]
  },
  {
    "emojis": "🦉🌙",
    "answer": "night owl",
    "answers": [
      "night owl"
    ]
  },
  {
    "emojis": "🐓🌅",
    "answer": "early bird",
    "answers": [
      "early bird"
    ]
  },
  {
    "emojis": "🐺🌕",
    "answer": "werewolf",
    "answers": [
      "werewolf"
    ]
  },
  {
    "emojis": "🦇🌑",
    "answer": "bat",
    "answers": [
      "bat"
    ]
  },
  {
    "emojis": "🌈🍀",
    "answer": "luck",
    "answers": [
      "lucky",
      "pot of gold"
    ]
  },
  {
    "emojis": "🪞✨",
    "answer": "mirror",
    "answers": [
      "mirror"
    ]
  },
  {
    "emojis": "🕰️🐇",
    "answer": "late rabbit",
    "answers": [
      "im late"
    ]
  },
  {
    "emojis": "🫖🍪",
    "answer": "tea and cookies",
    "answers": [
      "tea and cookies"
    ]
  },
  {
    "emojis": "🧂🍋",
    "answer": "salt lemon",
    "answers": [
      "salt and lemon"
    ]
  },
  {
    "emojis": "🥑🍞",
    "answer": "avocado toast",
    "answers": [
      "avocado toast"
    ]
  },
  {
    "emojis": "🫐🥞",
    "answer": "blueberry pancakes",
    "answers": [
      "blueberry pancakes"
    ]
  },
  {
    "emojis": "🍫🔥",
    "answer": "smores",
    "answers": [
      "smores",
      "s mores"
    ]
  },
  {
    "emojis": "🐭🧀74",
    "answer": "mouse cheese",
    "answers": [
      "mouse"
    ]
  },
  {
    "emojis": "👻🏠75",
    "answer": "haunted house",
    "answers": [
      "haunted house"
    ]
  },
  {
    "emojis": "🧛🩸76",
    "answer": "vampire",
    "answers": [
      "vampire"
    ]
  },
  {
    "emojis": "🧙🪄77",
    "answer": "wizard",
    "answers": [
      "wizard",
      "magic"
    ]
  },
  {
    "emojis": "🧚✨78",
    "answer": "fairy",
    "answers": [
      "fairy"
    ]
  },
  {
    "emojis": "🧞🪔79",
    "answer": "genie",
    "answers": [
      "genie",
      "genie in a bottle"
    ]
  },
  {
    "emojis": "🍕🧀80",
    "answer": "pizza cheese",
    "answers": [
      "cheese pizza",
      "pizza"
    ]
  },
  {
    "emojis": "🍩🕳️81",
    "answer": "donut hole",
    "answers": [
      "donut hole"
    ]
  },
  {
    "emojis": "🐸👑82",
    "answer": "frog prince",
    "answers": [
      "frog prince",
      "the frog prince"
    ]
  },
  {
    "emojis": "🐻🍯83",
    "answer": "bear honey",
    "answers": [
      "winnie the pooh",
      "pooh bear"
    ]
  },
  {
    "emojis": "🐭🧀84",
    "answer": "mouse cheese",
    "answers": [
      "mouse"
    ]
  }
];
module.exports={EMOJI_RIDDLES};

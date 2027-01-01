'use strict';
const UNSCRAMBLE_WORDS = [
  {
    "word": "cat",
    "category": "animals"
  },
  {
    "word": "dog",
    "category": "animals"
  },
  {
    "word": "bird",
    "category": "animals"
  },
  {
    "word": "fish",
    "category": "animals"
  },
  {
    "word": "rabbit",
    "category": "animals"
  },
  {
    "word": "fox",
    "category": "animals"
  },
  {
    "word": "bear",
    "category": "animals"
  },
  {
    "word": "deer",
    "category": "animals"
  },
  {
    "word": "wolf",
    "category": "animals"
  },
  {
    "word": "duck",
    "category": "animals"
  },
  {
    "word": "frog",
    "category": "animals"
  },
  {
    "word": "mouse",
    "category": "animals"
  },
  {
    "word": "horse",
    "category": "animals"
  },
  {
    "word": "pony",
    "category": "animals"
  },
  {
    "word": "goat",
    "category": "animals"
  },
  {
    "word": "sheep",
    "category": "animals"
  },
  {
    "word": "pig",
    "category": "animals"
  },
  {
    "word": "cow",
    "category": "animals"
  },
  {
    "word": "lion",
    "category": "animals"
  },
  {
    "word": "tiger",
    "category": "animals"
  },
  {
    "word": "zebra",
    "category": "animals"
  },
  {
    "word": "panda",
    "category": "animals"
  },
  {
    "word": "koala",
    "category": "animals"
  },
  {
    "word": "otter",
    "category": "animals"
  },
  {
    "word": "seal",
    "category": "animals"
  },
  {
    "word": "whale",
    "category": "animals"
  },
  {
    "word": "dolphin",
    "category": "animals"
  },
  {
    "word": "penguin",
    "category": "animals"
  },
  {
    "word": "owl",
    "category": "animals"
  },
  {
    "word": "eagle",
    "category": "animals"
  },
  {
    "word": "hawk",
    "category": "animals"
  },
  {
    "word": "butterfly",
    "category": "animals"
  },
  {
    "word": "bee",
    "category": "animals"
  },
  {
    "word": "ant",
    "category": "animals"
  },
  {
    "word": "apple",
    "category": "food"
  },
  {
    "word": "banana",
    "category": "food"
  },
  {
    "word": "bread",
    "category": "food"
  },
  {
    "word": "pizza",
    "category": "food"
  },
  {
    "word": "pasta",
    "category": "food"
  },
  {
    "word": "soup",
    "category": "food"
  },
  {
    "word": "salad",
    "category": "food"
  },
  {
    "word": "muffin",
    "category": "food"
  },
  {
    "word": "cookie",
    "category": "food"
  },
  {
    "word": "cake",
    "category": "food"
  },
  {
    "word": "pie",
    "category": "food"
  },
  {
    "word": "toast",
    "category": "food"
  },
  {
    "word": "cheese",
    "category": "food"
  },
  {
    "word": "yogurt",
    "category": "food"
  },
  {
    "word": "honey",
    "category": "food"
  },
  {
    "word": "jam",
    "category": "food"
  },
  {
    "word": "rice",
    "category": "food"
  },
  {
    "word": "bean",
    "category": "food"
  },
  {
    "word": "corn",
    "category": "food"
  },
  {
    "word": "berry",
    "category": "food"
  },
  {
    "word": "peach",
    "category": "food"
  },
  {
    "word": "grape",
    "category": "food"
  },
  {
    "word": "lemon",
    "category": "food"
  },
  {
    "word": "orange",
    "category": "food"
  },
  {
    "word": "melon",
    "category": "food"
  },
  {
    "word": "mango",
    "category": "food"
  },
  {
    "word": "cherry",
    "category": "food"
  },
  {
    "word": "carrot",
    "category": "food"
  },
  {
    "word": "potato",
    "category": "food"
  },
  {
    "word": "onion",
    "category": "food"
  },
  {
    "word": "garlic",
    "category": "food"
  },
  {
    "word": "blanket",
    "category": "home"
  },
  {
    "word": "pillow",
    "category": "home"
  },
  {
    "word": "candle",
    "category": "home"
  },
  {
    "word": "lantern",
    "category": "home"
  },
  {
    "word": "window",
    "category": "home"
  },
  {
    "word": "mirror",
    "category": "home"
  },
  {
    "word": "carpet",
    "category": "home"
  },
  {
    "word": "curtain",
    "category": "home"
  },
  {
    "word": "kettle",
    "category": "home"
  },
  {
    "word": "teapot",
    "category": "home"
  },
  {
    "word": "spoon",
    "category": "home"
  },
  {
    "word": "fork",
    "category": "home"
  },
  {
    "word": "plate",
    "category": "home"
  },
  {
    "word": "bowl",
    "category": "home"
  },
  {
    "word": "basket",
    "category": "home"
  },
  {
    "word": "drawer",
    "category": "home"
  },
  {
    "word": "closet",
    "category": "home"
  },
  {
    "word": "sofa",
    "category": "home"
  },
  {
    "word": "lamp",
    "category": "home"
  },
  {
    "word": "quilt",
    "category": "home"
  },
  {
    "word": "ocean",
    "category": "nature"
  },
  {
    "word": "river",
    "category": "nature"
  },
  {
    "word": "lake",
    "category": "nature"
  },
  {
    "word": "forest",
    "category": "nature"
  },
  {
    "word": "meadow",
    "category": "nature"
  },
  {
    "word": "mountain",
    "category": "nature"
  },
  {
    "word": "valley",
    "category": "nature"
  },
  {
    "word": "cloud",
    "category": "nature"
  },
  {
    "word": "storm",
    "category": "nature"
  },
  {
    "word": "rainbow",
    "category": "nature"
  },
  {
    "word": "flower",
    "category": "nature"
  },
  {
    "word": "garden",
    "category": "nature"
  },
  {
    "word": "blossom",
    "category": "nature"
  },
  {
    "word": "petal",
    "category": "nature"
  },
  {
    "word": "leaf",
    "category": "nature"
  },
  {
    "word": "stone",
    "category": "nature"
  },
  {
    "word": "pebble",
    "category": "nature"
  },
  {
    "word": "brook",
    "category": "nature"
  },
  {
    "word": "waterfall",
    "category": "nature"
  },
  {
    "word": "island",
    "category": "nature"
  },
  {
    "word": "beach",
    "category": "nature"
  },
  {
    "word": "shore",
    "category": "nature"
  },
  {
    "word": "sunset",
    "category": "nature"
  },
  {
    "word": "sunrise",
    "category": "nature"
  },
  {
    "word": "pencil",
    "category": "school"
  },
  {
    "word": "eraser",
    "category": "school"
  },
  {
    "word": "crayon",
    "category": "school"
  },
  {
    "word": "binder",
    "category": "school"
  },
  {
    "word": "notebook",
    "category": "school"
  },
  {
    "word": "teacher",
    "category": "school"
  },
  {
    "word": "student",
    "category": "school"
  },
  {
    "word": "recess",
    "category": "school"
  },
  {
    "word": "library",
    "category": "school"
  },
  {
    "word": "science",
    "category": "school"
  },
  {
    "word": "history",
    "category": "school"
  },
  {
    "word": "reading",
    "category": "school"
  },
  {
    "word": "writing",
    "category": "school"
  },
  {
    "word": "math",
    "category": "school"
  },
  {
    "word": "puzzle",
    "category": "school"
  },
  {
    "word": "quiz",
    "category": "school"
  },
  {
    "word": "lesson",
    "category": "school"
  },
  {
    "word": "sunny",
    "category": "weather"
  },
  {
    "word": "rainy",
    "category": "weather"
  },
  {
    "word": "windy",
    "category": "weather"
  },
  {
    "word": "cloudy",
    "category": "weather"
  },
  {
    "word": "snowy",
    "category": "weather"
  },
  {
    "word": "foggy",
    "category": "weather"
  },
  {
    "word": "chilly",
    "category": "weather"
  },
  {
    "word": "breezy",
    "category": "weather"
  },
  {
    "word": "stormy",
    "category": "weather"
  },
  {
    "word": "thunder",
    "category": "weather"
  },
  {
    "word": "lightning",
    "category": "weather"
  },
  {
    "word": "drizzle",
    "category": "weather"
  },
  {
    "word": "frost",
    "category": "weather"
  },
  {
    "word": "stream",
    "category": "home"
  },
  {
    "word": "smile",
    "category": "nature"
  },
  {
    "word": "laugh",
    "category": "school"
  },
  {
    "word": "friend",
    "category": "home"
  },
  {
    "word": "family",
    "category": "food"
  },
  {
    "word": "picnic",
    "category": "nature"
  },
  {
    "word": "campfire",
    "category": "school"
  },
  {
    "word": "marshmallow",
    "category": "home"
  },
  {
    "word": "sweater",
    "category": "food"
  },
  {
    "word": "slippers",
    "category": "nature"
  },
  {
    "word": "cocoa",
    "category": "school"
  },
  {
    "word": "waffle",
    "category": "home"
  },
  {
    "word": "pancake",
    "category": "food"
  },
  {
    "word": "biscuit",
    "category": "nature"
  },
  {
    "word": "lighthouse",
    "category": "nature"
  },
  {
    "word": "lantern",
    "category": "home"
  },
  {
    "word": "campfire",
    "category": "home"
  },
  {
    "word": "muffin",
    "category": "home"
  },
  {
    "word": "puzzle",
    "category": "home"
  },
  {
    "word": "sweater",
    "category": "home"
  },
  {
    "word": "slippers",
    "category": "home"
  },
  {
    "word": "amber",
    "category": "nature"
  },
  {
    "word": "aspen",
    "category": "nature"
  },
  {
    "word": "bagel",
    "category": "nature"
  },
  {
    "word": "birch",
    "category": "nature"
  },
  {
    "word": "cedar",
    "category": "nature"
  },
  {
    "word": "comet",
    "category": "nature"
  },
  {
    "word": "coral",
    "category": "nature"
  },
  {
    "word": "denim",
    "category": "nature"
  },
  {
    "word": "ember",
    "category": "nature"
  },
  {
    "word": "fern",
    "category": "nature"
  },
  {
    "word": "ginger",
    "category": "nature"
  },
  {
    "word": "hazel",
    "category": "nature"
  },
  {
    "word": "indigo",
    "category": "nature"
  },
  {
    "word": "jasper",
    "category": "nature"
  },
  {
    "word": "kelp",
    "category": "nature"
  },
  {
    "word": "linen",
    "category": "nature"
  },
  {
    "word": "maple",
    "category": "nature"
  },
  {
    "word": "nectar",
    "category": "nature"
  },
  {
    "word": "olive",
    "category": "nature"
  },
  {
    "word": "quartz",
    "category": "nature"
  },
  {
    "word": "sage",
    "category": "nature"
  },
  {
    "word": "tulip",
    "category": "nature"
  },
  {
    "word": "velvet",
    "category": "nature"
  },
  {
    "word": "willow",
    "category": "nature"
  }
];
module.exports = { UNSCRAMBLE_WORDS };

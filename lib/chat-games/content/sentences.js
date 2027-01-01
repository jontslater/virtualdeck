'use strict';
const SENTENCES = [
  {
    "prompt": "A stitch in time saves ____",
    "answer": "nine",
    "answers": [
      "nine"
    ]
  },
  {
    "prompt": "The early bird catches the ____",
    "answer": "worm",
    "answers": [
      "worm"
    ]
  },
  {
    "prompt": "Better late than ____",
    "answer": "never",
    "answers": [
      "never"
    ]
  },
  {
    "prompt": "Actions speak louder than ____",
    "answer": "words",
    "answers": [
      "words"
    ]
  },
  {
    "prompt": "Dont count your chickens before they ____",
    "answer": "hatch",
    "answers": [
      "hatch"
    ]
  },
  {
    "prompt": "Every cloud has a silver ____",
    "answer": "lining",
    "answers": [
      "lining"
    ]
  },
  {
    "prompt": "When it rains it ____",
    "answer": "pours",
    "answers": [
      "pours"
    ]
  },
  {
    "prompt": "Look before you ____",
    "answer": "leap",
    "answers": [
      "leap"
    ]
  },
  {
    "prompt": "Practice makes ____",
    "answer": "perfect",
    "answers": [
      "perfect"
    ]
  },
  {
    "prompt": "Two heads are better than ____",
    "answer": "one",
    "answers": [
      "one"
    ]
  },
  {
    "prompt": "A penny saved is a penny ____",
    "answer": "earned",
    "answers": [
      "earned"
    ]
  },
  {
    "prompt": "Curiosity killed the ____",
    "answer": "cat",
    "answers": [
      "cat"
    ]
  },
  {
    "prompt": "Dont put all your eggs in one ____",
    "answer": "basket",
    "answers": [
      "basket"
    ]
  },
  {
    "prompt": "Easy come easy ____",
    "answer": "go",
    "answers": [
      "go"
    ]
  },
  {
    "prompt": "Fortune favors the ____",
    "answer": "bold",
    "answers": [
      "bold"
    ]
  },
  {
    "prompt": "Honesty is the best ____",
    "answer": "policy",
    "answers": [
      "policy"
    ]
  },
  {
    "prompt": "If the shoe ____",
    "answer": "fits",
    "answers": [
      "fits"
    ]
  },
  {
    "prompt": "Keep your chin ____",
    "answer": "up",
    "answers": [
      "up"
    ]
  },
  {
    "prompt": "Laughter is the best ____",
    "answer": "medicine",
    "answers": [
      "medicine"
    ]
  },
  {
    "prompt": "Make hay while the sun ____",
    "answer": "shines",
    "answers": [
      "shines"
    ]
  },
  {
    "prompt": "No pain no ____",
    "answer": "gain",
    "answers": [
      "gain"
    ]
  },
  {
    "prompt": "Out of sight out of ____",
    "answer": "mind",
    "answers": [
      "mind"
    ]
  },
  {
    "prompt": "Slow and steady wins the ____",
    "answer": "race",
    "answers": [
      "race"
    ]
  },
  {
    "prompt": "The grass is always greener on the other ____",
    "answer": "side",
    "answers": [
      "side"
    ]
  },
  {
    "prompt": "Time flies when youre having ____",
    "answer": "fun",
    "answers": [
      "fun"
    ]
  },
  {
    "prompt": "Where theres a will theres a ____",
    "answer": "way",
    "answers": [
      "way"
    ]
  },
  {
    "prompt": "You cant judge a book by its ____",
    "answer": "cover",
    "answers": [
      "cover"
    ]
  },
  {
    "prompt": "A watched pot never ____",
    "answer": "boils",
    "answers": [
      "boils"
    ]
  },
  {
    "prompt": "Beauty is in the eye of the ____",
    "answer": "beholder",
    "answers": [
      "beholder"
    ]
  },
  {
    "prompt": "Birds of a feather flock ____",
    "answer": "together",
    "answers": [
      "together"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  },
  {
    "prompt": "Fill in: home is where the ____ is",
    "answer": "heart",
    "answers": [
      "heart"
    ]
  }
];
const FREE_PROMPTS = [
  "The coziest rainy-day activity is ____",
  "My favorite comfort food is ____",
  "The best picnic snack is ____",
  "I feel happy when ____",
  "My dream vacation is ____",
  "The coziest rainy-day activity is ____",
  "My favorite comfort food is ____",
  "The best picnic snack is ____",
  "I feel happy when ____",
  "My dream vacation is ____",
  "The coziest rainy-day activity is ____",
  "My favorite comfort food is ____",
  "The best picnic snack is ____",
  "I feel happy when ____",
  "My dream vacation is ____",
  "The coziest rainy-day activity is ____",
  "My favorite comfort food is ____",
  "The best picnic snack is ____",
  "I feel happy when ____",
  "My dream vacation is ____",
  "The coziest rainy-day activity is ____",
  "My favorite comfort food is ____",
  "The best picnic snack is ____",
  "I feel happy when ____",
  "My dream vacation is ____",
  "The coziest rainy-day activity is ____",
  "My favorite comfort food is ____",
  "The best picnic snack is ____",
  "I feel happy when ____",
  "My dream vacation is ____",
  "The coziest rainy-day activity is ____",
  "My favorite comfort food is ____",
  "The best picnic snack is ____",
  "I feel happy when ____",
  "My dream vacation is ____",
  "The coziest rainy-day activity is ____",
  "My favorite comfort food is ____",
  "The best picnic snack is ____",
  "I feel happy when ____",
  "My dream vacation is ____"
];
module.exports={SENTENCES,FREE_PROMPTS};

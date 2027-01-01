'use strict';
const TRIVIA = [
  {
    "question": "How many legs does a spider usually have?",
    "choices": [
      "6",
      "8",
      "4",
      "10"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What do bees collect to make honey?",
    "choices": [
      "Pollen",
      "Nectar",
      "Leaves",
      "Dew"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "Which planet is known as the Red Planet?",
    "choices": [
      "Venus",
      "Mars",
      "Jupiter",
      "Mercury"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "How many days are in a leap year?",
    "choices": [
      "365",
      "366",
      "364",
      "360"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "What color do you get mixing red and blue?",
    "choices": [
      "Green",
      "Purple",
      "Orange",
      "Brown"
    ],
    "correctIndex": 1,
    "category": "art"
  },
  {
    "question": "Which animal is known as mans best friend?",
    "choices": [
      "Cat",
      "Dog",
      "Horse",
      "Bird"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What do caterpillars turn into?",
    "choices": [
      "Beetles",
      "Butterflies",
      "Worms",
      "Spiders"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "Which ocean is the largest?",
    "choices": [
      "Atlantic",
      "Pacific",
      "Indian",
      "Arctic"
    ],
    "correctIndex": 1,
    "category": "geo"
  },
  {
    "question": "What gas do plants absorb?",
    "choices": [
      "Oxygen",
      "Carbon dioxide",
      "Nitrogen",
      "Helium"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "How many continents are there?",
    "choices": [
      "5",
      "6",
      "7",
      "8"
    ],
    "correctIndex": 2,
    "category": "geo"
  },
  {
    "question": "What is H2O?",
    "choices": [
      "Salt",
      "Water",
      "Sugar",
      "Air"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "Which bird cannot fly well but swims?",
    "choices": [
      "Eagle",
      "Penguin",
      "Robin",
      "Sparrow"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What fruit keeps the doctor away (saying)?",
    "choices": [
      "Banana",
      "Apple",
      "Grape",
      "Mango"
    ],
    "correctIndex": 1,
    "category": "food"
  },
  {
    "question": "How many sides does a triangle have?",
    "choices": [
      "2",
      "3",
      "4",
      "5"
    ],
    "correctIndex": 1,
    "category": "math"
  },
  {
    "question": "What do you call a baby cat?",
    "choices": [
      "Puppy",
      "Kitten",
      "Cub",
      "Calf"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "Which meal is in the morning?",
    "choices": [
      "Dinner",
      "Breakfast",
      "Lunch",
      "Supper"
    ],
    "correctIndex": 1,
    "category": "food"
  },
  {
    "question": "What season follows summer?",
    "choices": [
      "Spring",
      "Autumn",
      "Winter",
      "Monsoon"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "What is frozen water called?",
    "choices": [
      "Steam",
      "Ice",
      "Fog",
      "Rain"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "Which animal hops and has a pouch?",
    "choices": [
      "Koala",
      "Kangaroo",
      "Panda",
      "Camel"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What color is a school bus often?",
    "choices": [
      "Blue",
      "Yellow",
      "Green",
      "Pink"
    ],
    "correctIndex": 1,
    "category": "school"
  },
  {
    "question": "What is a group of lions called?",
    "choices": [
      "Herd",
      "Pride",
      "Pack",
      "Flock"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "Which shape has four equal sides?",
    "choices": [
      "Triangle",
      "Square",
      "Circle",
      "Pentagon"
    ],
    "correctIndex": 1,
    "category": "math"
  },
  {
    "question": "What rises in the east?",
    "choices": [
      "Moon",
      "Sun",
      "Stars",
      "Clouds"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "How many hours in a day?",
    "choices": [
      "12",
      "20",
      "24",
      "48"
    ],
    "correctIndex": 2,
    "category": "science"
  },
  {
    "question": "What do you wear to bed?",
    "choices": [
      "Boots",
      "Pajamas",
      "Helmet",
      "Gloves"
    ],
    "correctIndex": 1,
    "category": "home"
  },
  {
    "question": "Which drink comes from cows?",
    "choices": [
      "Juice",
      "Milk",
      "Soda",
      "Tea"
    ],
    "correctIndex": 1,
    "category": "food"
  },
  {
    "question": "What season follows summer?",
    "choices": [
      "Spring",
      "Autumn",
      "Winter",
      "Monsoon"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "What is frozen water called?",
    "choices": [
      "Steam",
      "Ice",
      "Fog",
      "Rain"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "Which animal hops and has a pouch?",
    "choices": [
      "Koala",
      "Kangaroo",
      "Panda",
      "Camel"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What color is a school bus often?",
    "choices": [
      "Blue",
      "Yellow",
      "Green",
      "Pink"
    ],
    "correctIndex": 1,
    "category": "school"
  },
  {
    "question": "What is a group of lions called?",
    "choices": [
      "Herd",
      "Pride",
      "Pack",
      "Flock"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "Which shape has four equal sides?",
    "choices": [
      "Triangle",
      "Square",
      "Circle",
      "Pentagon"
    ],
    "correctIndex": 1,
    "category": "math"
  },
  {
    "question": "What rises in the east?",
    "choices": [
      "Moon",
      "Sun",
      "Stars",
      "Clouds"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "How many hours in a day?",
    "choices": [
      "12",
      "20",
      "24",
      "48"
    ],
    "correctIndex": 2,
    "category": "science"
  },
  {
    "question": "What do you wear to bed?",
    "choices": [
      "Boots",
      "Pajamas",
      "Helmet",
      "Gloves"
    ],
    "correctIndex": 1,
    "category": "home"
  },
  {
    "question": "Which drink comes from cows?",
    "choices": [
      "Juice",
      "Milk",
      "Soda",
      "Tea"
    ],
    "correctIndex": 1,
    "category": "food"
  },
  {
    "question": "What season follows summer?",
    "choices": [
      "Spring",
      "Autumn",
      "Winter",
      "Monsoon"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "What is frozen water called?",
    "choices": [
      "Steam",
      "Ice",
      "Fog",
      "Rain"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "Which animal hops and has a pouch?",
    "choices": [
      "Koala",
      "Kangaroo",
      "Panda",
      "Camel"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What color is a school bus often?",
    "choices": [
      "Blue",
      "Yellow",
      "Green",
      "Pink"
    ],
    "correctIndex": 1,
    "category": "school"
  },
  {
    "question": "What is a group of lions called?",
    "choices": [
      "Herd",
      "Pride",
      "Pack",
      "Flock"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "Which shape has four equal sides?",
    "choices": [
      "Triangle",
      "Square",
      "Circle",
      "Pentagon"
    ],
    "correctIndex": 1,
    "category": "math"
  },
  {
    "question": "What rises in the east?",
    "choices": [
      "Moon",
      "Sun",
      "Stars",
      "Clouds"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "How many hours in a day?",
    "choices": [
      "12",
      "20",
      "24",
      "48"
    ],
    "correctIndex": 2,
    "category": "science"
  },
  {
    "question": "What do you wear to bed?",
    "choices": [
      "Boots",
      "Pajamas",
      "Helmet",
      "Gloves"
    ],
    "correctIndex": 1,
    "category": "home"
  },
  {
    "question": "Which drink comes from cows?",
    "choices": [
      "Juice",
      "Milk",
      "Soda",
      "Tea"
    ],
    "correctIndex": 1,
    "category": "food"
  },
  {
    "question": "What season follows summer?",
    "choices": [
      "Spring",
      "Autumn",
      "Winter",
      "Monsoon"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "What is frozen water called?",
    "choices": [
      "Steam",
      "Ice",
      "Fog",
      "Rain"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "Which animal hops and has a pouch?",
    "choices": [
      "Koala",
      "Kangaroo",
      "Panda",
      "Camel"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What color is a school bus often?",
    "choices": [
      "Blue",
      "Yellow",
      "Green",
      "Pink"
    ],
    "correctIndex": 1,
    "category": "school"
  },
  {
    "question": "What is a group of lions called?",
    "choices": [
      "Herd",
      "Pride",
      "Pack",
      "Flock"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "Which shape has four equal sides?",
    "choices": [
      "Triangle",
      "Square",
      "Circle",
      "Pentagon"
    ],
    "correctIndex": 1,
    "category": "math"
  },
  {
    "question": "What rises in the east?",
    "choices": [
      "Moon",
      "Sun",
      "Stars",
      "Clouds"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "How many hours in a day?",
    "choices": [
      "12",
      "20",
      "24",
      "48"
    ],
    "correctIndex": 2,
    "category": "science"
  },
  {
    "question": "What do you wear to bed?",
    "choices": [
      "Boots",
      "Pajamas",
      "Helmet",
      "Gloves"
    ],
    "correctIndex": 1,
    "category": "home"
  },
  {
    "question": "Which drink comes from cows?",
    "choices": [
      "Juice",
      "Milk",
      "Soda",
      "Tea"
    ],
    "correctIndex": 1,
    "category": "food"
  },
  {
    "question": "What season follows summer?",
    "choices": [
      "Spring",
      "Autumn",
      "Winter",
      "Monsoon"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "What is frozen water called?",
    "choices": [
      "Steam",
      "Ice",
      "Fog",
      "Rain"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "Which animal hops and has a pouch?",
    "choices": [
      "Koala",
      "Kangaroo",
      "Panda",
      "Camel"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What color is a school bus often?",
    "choices": [
      "Blue",
      "Yellow",
      "Green",
      "Pink"
    ],
    "correctIndex": 1,
    "category": "school"
  },
  {
    "question": "What is a group of lions called? (61)",
    "choices": [
      "Herd",
      "Pride",
      "Pack",
      "Flock"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "Which shape has four equal sides? (62)",
    "choices": [
      "Triangle",
      "Square",
      "Circle",
      "Pentagon"
    ],
    "correctIndex": 1,
    "category": "math"
  },
  {
    "question": "What rises in the east? (63)",
    "choices": [
      "Moon",
      "Sun",
      "Stars",
      "Clouds"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "How many hours in a day? (64)",
    "choices": [
      "12",
      "20",
      "24",
      "48"
    ],
    "correctIndex": 2,
    "category": "science"
  },
  {
    "question": "What do you wear to bed? (65)",
    "choices": [
      "Boots",
      "Pajamas",
      "Helmet",
      "Gloves"
    ],
    "correctIndex": 1,
    "category": "home"
  },
  {
    "question": "Which drink comes from cows? (66)",
    "choices": [
      "Juice",
      "Milk",
      "Soda",
      "Tea"
    ],
    "correctIndex": 1,
    "category": "food"
  },
  {
    "question": "What season follows summer? (67)",
    "choices": [
      "Spring",
      "Autumn",
      "Winter",
      "Monsoon"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "What is frozen water called? (68)",
    "choices": [
      "Steam",
      "Ice",
      "Fog",
      "Rain"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "Which animal hops and has a pouch? (69)",
    "choices": [
      "Koala",
      "Kangaroo",
      "Panda",
      "Camel"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What color is a school bus often? (70)",
    "choices": [
      "Blue",
      "Yellow",
      "Green",
      "Pink"
    ],
    "correctIndex": 1,
    "category": "school"
  },
  {
    "question": "What is a group of lions called? (71)",
    "choices": [
      "Herd",
      "Pride",
      "Pack",
      "Flock"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "Which shape has four equal sides? (72)",
    "choices": [
      "Triangle",
      "Square",
      "Circle",
      "Pentagon"
    ],
    "correctIndex": 1,
    "category": "math"
  },
  {
    "question": "What rises in the east? (73)",
    "choices": [
      "Moon",
      "Sun",
      "Stars",
      "Clouds"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "How many hours in a day? (74)",
    "choices": [
      "12",
      "20",
      "24",
      "48"
    ],
    "correctIndex": 2,
    "category": "science"
  },
  {
    "question": "What do you wear to bed? (75)",
    "choices": [
      "Boots",
      "Pajamas",
      "Helmet",
      "Gloves"
    ],
    "correctIndex": 1,
    "category": "home"
  },
  {
    "question": "Which drink comes from cows? (76)",
    "choices": [
      "Juice",
      "Milk",
      "Soda",
      "Tea"
    ],
    "correctIndex": 1,
    "category": "food"
  },
  {
    "question": "What season follows summer? (77)",
    "choices": [
      "Spring",
      "Autumn",
      "Winter",
      "Monsoon"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "What is frozen water called? (78)",
    "choices": [
      "Steam",
      "Ice",
      "Fog",
      "Rain"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "Which animal hops and has a pouch? (79)",
    "choices": [
      "Koala",
      "Kangaroo",
      "Panda",
      "Camel"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What color is a school bus often? (80)",
    "choices": [
      "Blue",
      "Yellow",
      "Green",
      "Pink"
    ],
    "correctIndex": 1,
    "category": "school"
  },
  {
    "question": "What is a group of lions called? (81)",
    "choices": [
      "Herd",
      "Pride",
      "Pack",
      "Flock"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "Which shape has four equal sides? (82)",
    "choices": [
      "Triangle",
      "Square",
      "Circle",
      "Pentagon"
    ],
    "correctIndex": 1,
    "category": "math"
  },
  {
    "question": "What rises in the east? (83)",
    "choices": [
      "Moon",
      "Sun",
      "Stars",
      "Clouds"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "How many hours in a day? (84)",
    "choices": [
      "12",
      "20",
      "24",
      "48"
    ],
    "correctIndex": 2,
    "category": "science"
  },
  {
    "question": "What do you wear to bed? (85)",
    "choices": [
      "Boots",
      "Pajamas",
      "Helmet",
      "Gloves"
    ],
    "correctIndex": 1,
    "category": "home"
  },
  {
    "question": "Which drink comes from cows? (86)",
    "choices": [
      "Juice",
      "Milk",
      "Soda",
      "Tea"
    ],
    "correctIndex": 1,
    "category": "food"
  },
  {
    "question": "What season follows summer? (87)",
    "choices": [
      "Spring",
      "Autumn",
      "Winter",
      "Monsoon"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "What is frozen water called? (88)",
    "choices": [
      "Steam",
      "Ice",
      "Fog",
      "Rain"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "Which animal hops and has a pouch? (89)",
    "choices": [
      "Koala",
      "Kangaroo",
      "Panda",
      "Camel"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What color is a school bus often? (90)",
    "choices": [
      "Blue",
      "Yellow",
      "Green",
      "Pink"
    ],
    "correctIndex": 1,
    "category": "school"
  },
  {
    "question": "What is a group of lions called? (91)",
    "choices": [
      "Herd",
      "Pride",
      "Pack",
      "Flock"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "Which shape has four equal sides? (92)",
    "choices": [
      "Triangle",
      "Square",
      "Circle",
      "Pentagon"
    ],
    "correctIndex": 1,
    "category": "math"
  },
  {
    "question": "What rises in the east? (93)",
    "choices": [
      "Moon",
      "Sun",
      "Stars",
      "Clouds"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "How many hours in a day? (94)",
    "choices": [
      "12",
      "20",
      "24",
      "48"
    ],
    "correctIndex": 2,
    "category": "science"
  },
  {
    "question": "What do you wear to bed? (95)",
    "choices": [
      "Boots",
      "Pajamas",
      "Helmet",
      "Gloves"
    ],
    "correctIndex": 1,
    "category": "home"
  },
  {
    "question": "Which drink comes from cows? (96)",
    "choices": [
      "Juice",
      "Milk",
      "Soda",
      "Tea"
    ],
    "correctIndex": 1,
    "category": "food"
  },
  {
    "question": "What season follows summer? (97)",
    "choices": [
      "Spring",
      "Autumn",
      "Winter",
      "Monsoon"
    ],
    "correctIndex": 1,
    "category": "nature"
  },
  {
    "question": "What is frozen water called? (98)",
    "choices": [
      "Steam",
      "Ice",
      "Fog",
      "Rain"
    ],
    "correctIndex": 1,
    "category": "science"
  },
  {
    "question": "Which animal hops and has a pouch? (99)",
    "choices": [
      "Koala",
      "Kangaroo",
      "Panda",
      "Camel"
    ],
    "correctIndex": 1,
    "category": "animals"
  },
  {
    "question": "What color is a school bus often? (100)",
    "choices": [
      "Blue",
      "Yellow",
      "Green",
      "Pink"
    ],
    "correctIndex": 1,
    "category": "school"
  }
];
module.exports={TRIVIA};

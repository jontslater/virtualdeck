'use strict';

const THIS_OR_THAT = `
Tea|Coffee
Cats|Dogs
Beach|Mountains
Sweet|Savory
Books|Movies
Early bird|Night owl
Soup|Salad
Cake|Pie
Summer|Winter
Rain|Snow
Pancakes|Waffles
Spring|Autumn
Sunrise|Sunset
City life|Country life
Chocolate|Vanilla
Pizza|Tacos
Burgers|Hot dogs
Cookies|Brownies
Ice cream|Frozen yogurt
Apples|Oranges
Strawberries|Blueberries
Pasta|Rice
Ketchup|Mustard
Crunchy|Smooth
Popcorn|Pretzels
Lemonade|Iced tea
Hot cocoa|Apple cider
Toast|Bagels
Cereal|Oatmeal
Sushi|Ramen
Board games|Card games
Chess|Checkers
Puzzles|Crosswords
Knitting|Painting
Singing|Dancing
Piano|Guitar
Comedy|Adventure
Superheroes|Wizards
Dragons|Unicorns
Mermaids|Fairies
Pirates|Ninjas
Flying|Invisibility
Time travel|Teleportation
Window seat|Aisle seat
Road trip|Train ride
Camping|Hotel stay
Hiking|Swimming
Biking|Skating
Soccer|Basketball
Tennis|Golf
Skiing|Snowboarding
Sledding|Building snowmen
Slippers|Fuzzy socks
Hoodie|Sweater
Sneakers|Sandals
Bath|Shower
Fireplace|Heated blanket
Hammock|Rocking chair
Cook at home|Eat out
Breakfast|Dinner
Texting|Calling
Paper books|E-books
Pen|Pencil
Gold|Silver
Stars|Moon
Forest|Meadow
Ocean|Lake
Dolphins|Penguins
Owls|Foxes
Rabbits|Hamsters
Sunflowers|Roses
Plan ahead|Go with the flow
Big party|Quiet night in
Museums|Amusement parks
Roller coasters|Ferris wheels
`.trim().split('\n').map((l) => {
  const [a, b] = l.split('|');
  return { a, b };
});

module.exports = { THIS_OR_THAT };

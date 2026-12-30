// A mixed pile for trying Collect: our own test pictures (../models-lab/shots), a friend's list, one caption, two Google Maps links, one Reel link, and repeats on purpose.
export const BATCH = {
  'new-york': {
    list: ["Katz's Delicatessen", 'Tenement Museum', 'The High Line', 'Whitney Museum of American Art', 'Strand Book Store', 'Village Vanguard', 'Brooklyn Bridge', 'Economy Candy', 'Central Park', 'The Metropolitan Museum of Art', 'Grand Central Terminal', 'New York Public Library', 'Blue Bottle Coffee', 'katz deli'].join('\n'),
    caption: 'Perfect Sunday in the Village ☕️ cannoli at Caffe Reggio, then records at Generation Records and a walk to Washington Square Park #nyc',
    links: 'https://www.google.com/maps/search/?api=1&query=Chelsea+Market\nhttps://www.google.com/maps/search/?api=1&query=Levain+Bakery%2C+167+W+74th+St%2C+New+York\nhttps://www.instagram.com/reel/Cexample000/',
    shots: ['r10', 'r11', 'r12', 'r13', 'p04', 'r16'],
  },
  jaipur: {
    list: ['Hawa Mahal', 'City Palace', 'Jantar Mantar', 'Albert Hall Museum', 'Panna Meena ka Kund', 'Jal Mahal'].join('\n'),
    caption: 'Pink city in one day 🌸 sunrise at Hawa Mahal, kachori at Rawat Mishthan Bhandar, sunset from Nahargarh Fort #jaipur',
    links: 'https://www.google.com/maps/search/?api=1&query=Amber+Fort\nhttps://www.instagram.com/reel/Cexample000/',
    shots: ['r01', 'r02', 'r04'],
  },
};

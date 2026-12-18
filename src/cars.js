// Cars in the showroom. To add a car: drop its .glb in public/models and add an entry here.
//
// side:   -1 shows the car's other side (we want the nose pointing right, like the pictures)
// front:  1 if the car's nose points along +length in the model, -1 if it points the other way
// story:  one entry per side tab (Performance, Design, Safety, Luxury, Multimedia):
//         the text for the dark card on the right, plus a short line for the light card

// camera for each side tab: turn = degrees from the side view, tilt = camera height (90 = level),
// zoom = 1 fits the whole car, < 1 closer
export const TABS = [
  { name: 'Performance', view: { turn: 0, tilt: 84, zoom: 0.86 } },
  { name: 'Design', view: { turn: 40, tilt: 78, zoom: 0.84 } },
  { name: 'Safety', view: { turn: 90, tilt: 80, zoom: 0.8 } },
  { name: 'Luxury', view: { turn: -35, tilt: 64, zoom: 0.84 } },
  { name: 'Multimedia', view: { turn: 140, tilt: 74, zoom: 0.84 } },
];

const ic = (seats, engine, hp, rpm, drive, driveNote, gears, gearNote, sprint, top, topNote = '') => [
  { icon: 'seat', label: 'Passenger', value: String(seats), note: 'capacity' },
  { icon: 'engine', label: 'Engine', value: engine[0], note: engine[1] },
  { icon: 'power', label: 'Power', value: String(hp), unit: 'hp', note: rpm },
  { icon: 'drive', label: 'Drivetrain', value: drive, note: driveNote, dark: true },
  { icon: 'gear', label: 'Transmission', value: gears, note: gearNote },
  { icon: 'speed', label: 'Acceleration', value: String(sprint), unit: 'sec', note: '0–100 km/h' },
  { icon: 'top', label: 'Top Speed', value: String(top), unit: 'km/h', note: topNote || 'limited' },
];

export const cars = [
  {
    id: 'g63',
    make: 'Mercedes-AMG',
    model: 'G 63',
    year: 2020,
    mark: 'G 63',
    body: 'SUV',
    price: 156450,
    glb: '/models/g63.glb',
    finish: 'candy', // see finish.js
    front: 1,
    side: -1,
    sideTrunk: true,
    about: 'Built by hand in Graz since 1979. The AMG G 63 keeps the square shape and three locking differentials, and adds a hand-built biturbo V8.',
    story: [
      ['Handcrafted biturbo V8', 'One engineer in Affalterbach builds the 4.0-litre V8 and signs it. 585 hp and 850 Nm move 2.5 tonnes to 100 km/h in 4.5 seconds.', 'AMG SPEEDSHIFT TCT 9G'],
      ['An icon since 1979', 'Flat glass, exposed door hinges and the spare wheel on the tailgate. The Panamericana grille and wide arches make it the boldest G yet.', 'AMG Panamericana grille'],
      ['Built for any road', 'Three 100% differential locks, 241 mm of ground clearance and 700 mm wading depth, with assists watching the lane and the blind spot.', 'Driving Assistance Package'],
      ['Nappa and carbon', 'Diamond-stitched Nappa leather, heated and cooled massage seats and carbon-fibre trim, finished to the buyer’s order.', 'G manufaktur programme'],
      ['Widescreen cockpit', 'Two 12.3-inch screens under one glass panel, Burmester surround sound and 64 colours of ambient light.', 'Burmester surround sound'],
    ],
    specs: ic(5, ['4.0 L V8', 'biturbo'], 585, '@ 6,000 rpm', '4MATIC', '3 differential locks', '9-speed', 'AMG SPEEDSHIFT TCT', 4.5, 220, '240 with Driver’s Package'),
  },
  {
    id: 'maybach',
    page: '#1b1c20', // the showroom turns this colour (no page colour = white)
    make: 'Mercedes-Maybach',
    model: 'GLS 600',
    year: 2022,
    mark: 'GLS 600',
    body: 'SUV',
    price: 160500,
    glb: '/models/maybach.glb',
    finish: 'lacquer', // see finish.js
    tint: /^gls_(sunroof|doorglass_R[LR])/, // its rear glass came as a mirror
    front: 1,
    side: -1,
    about: 'The most luxurious SUV Mercedes builds. Two-tone paint, a chrome Maybach grille and rear seats that recline like first class.',
    story: [
      ['V8 with EQ Boost', 'A 4.0-litre biturbo V8 with a 48-volt starter-generator adds 22 hp on demand. Silky, quiet and quick for a 2.8-tonne car.', '9G-TRONIC automatic'],
      ['Two-tone presence', 'Hand-applied two-tone paint with a fine dividing line, 23-inch forged wheels and Maybach badges on the D-pillars.', 'Maybach two-tone paint'],
      ['E-Active Body Control', 'The suspension reads the road with a camera and lifts each wheel ahead of bumps. It can even lean into corners.', 'PRE-SAFE Impulse Side'],
      ['First-class rear', 'Two executive seats with calf rests, massage, a fridge and silver-plated champagne flutes between them.', 'Executive Rear Seat Package'],
      ['MBUX Rear Tablet', 'A removable tablet controls the seats, climate and Burmester 4D sound, which moves with the music.', 'Burmester 4D surround'],
    ],
    specs: ic(4, ['4.0 L V8', 'biturbo + EQ Boost'], 557, '@ 6,000 rpm', '4MATIC', 'all-wheel drive', '9-speed', '9G-TRONIC', 4.9, 250),
  },
  {
    id: 'ghost',
    page: '#686c72', // the showroom turns this colour (no page colour = white)
    make: 'Rolls-Royce',
    model: 'Ghost',
    year: 2021,
    mark: 'Ghost',
    body: 'Sedan',
    price: 311900,
    glb: '/models/ghost.glb',
    rhd: true, // the steering wheel is on the right
    finish: 'satin', // see finish.js
    front: 1,
    side: -1,
    coach: true,
    about: 'The quietest Rolls-Royce yet. A hand-built aluminium body, rear coach doors and a cabin tuned so you hear almost nothing of the road.',
    story: [
      ['Twin-turbo V12', 'A 6.75-litre V12 with 571 hp and 850 Nm from just 1,600 rpm. It pulls like a wave rather than a punch.', '8-speed satellite-aided gearbox'],
      ['Post-opulent design', 'One unbroken panel from the windscreen to the rear, a lit Pantheon grille and the Spirit of Ecstasy on the nose.', 'Illuminated Pantheon grille'],
      ['Magic Carpet Ride', 'A camera reads the road ahead and the Planar suspension adjusts before the wheels reach a bump.', 'Flagbearer camera system'],
      ['Coach doors', 'Rear doors open from the back and close with a touch. Over 100 kg of sound insulation keeps the cabin hushed.', 'Power-closing coach doors'],
      ['Starlight Headliner', 'Hundreds of hand-placed fibre-optic stars in the roof, and a glowing fascia with 90,000 laser-etched dots.', 'Bespoke audio, 18 speakers'],
    ],
    specs: ic(5, ['6.75 L V12', 'twin-turbo'], 571, '@ 5,000 rpm', 'AWD', 'all-wheel steering', '8-speed', 'automatic', 4.8, 250),
  },

  {
    id: 'dawn',
    page: '#34475a', // the showroom turns this colour (no page colour = white)
    make: 'Rolls-Royce',
    model: 'Dawn',
    year: 2016,
    mark: 'Dawn',
    body: 'Convertible',
    price: 335000,
    glb: '/models/dawn.glb',
    finish: 'metallic', // see finish.js
    front: 1,
    side: -1,
    coachFront: true,
    about: 'A four-seat Rolls-Royce with a soft top that folds away in silence, in 22 seconds, at up to 50 km/h.',
    story: [
      ['6.6-litre V12', 'Twin turbochargers give 563 hp and 780 Nm, sent through a satellite-aided 8-speed gearbox that reads the road ahead.', 'Satellite-aided transmission'],
      ['Open-air design', 'A long bonnet, rear-hinged coach doors and a fabric roof that folds under a wooden tonneau cover.', 'Silent fabric roof'],
      ['Quiet at speed', 'The roof is as quiet as a coupe when closed, and the body is stiffened so the car feels solid with the top down.', 'Active safety systems'],
      ['Four real seats', 'Room for four adults, with the canadel wood panelling flowing from the rear deck into the cabin.', 'Canadel wood panelling'],
      ['Bespoke audio', '16 speakers, a rotary controller and a head-up display, all hidden in a cabin that looks almost classic.', 'Bespoke audio, 16 speakers'],
    ],
    specs: ic(4, ['6.6 L V12', 'twin-turbo'], 563, '@ 5,250 rpm', 'RWD', 'rear-wheel drive', '8-speed', 'ZF automatic', 4.9, 250),
  },
  {
    id: 'db11',
    page: '#0d4a33', // the showroom turns this colour (no page colour = white)
    make: 'Aston Martin',
    model: 'DB11',
    year: 2018,
    mark: 'DB11',
    body: 'Coupe',
    price: 205600,
    glb: '/models/db11.glb',
    seat: -0.07, // long bonnet: the seats sit further back (part of the car's length)
    finish: 'candy', // see finish.js
    front: 1,
    side: -1,
    about: 'A grand tourer for long, fast days. A front-mid twin-turbo V12, a clamshell bonnet and swan-wing doors that rise as they open.',
    story: [
      ['5.2-litre V12', 'Twin turbochargers, 608 hp and 700 Nm. It cruises quietly and still reaches 100 km/h in under four seconds.', 'ZF 8-speed automatic'],
      ['Aeroblade', 'Air flows through hidden ducts in the rear pillars and out over the boot lid, holding the car down without a big wing.', 'Clamshell bonnet'],
      ['Adaptive damping', 'Three driving modes change the dampers, steering and throttle from soft GT to sharp Sport Plus.', 'GT, Sport and Sport Plus'],
      ['Hand-trimmed cabin', 'Bridge of Weir leather, hand stitching and a choice of open-pore woods, carbon or piano black.', 'Heated and cooled seats'],
      ['Infotainment', 'An 8-inch screen, a 12-inch digital cluster and Bang & Olufsen BeoSound sound with 13 speakers.', 'B&O BeoSound'],
    ],
    specs: ic(4, ['5.2 L V12', 'twin-turbo'], 608, '@ 6,500 rpm', 'RWD', 'limited-slip differential', '8-speed', 'ZF automatic', 3.9, 322, 'top speed'),
  },

  {
    id: 'xb7',
    page: '#1a3c98', // the showroom turns this colour (no page colour = white)
    make: 'BMW Alpina',
    model: 'XB7',
    year: 2021,
    mark: 'XB7',
    body: 'SUV',
    price: 141300,
    glb: '/models/xb7.glb',
    finish: 'metallic', // see finish.js
    front: 1,
    side: -1,
    about: 'Alpina takes the BMW X7 and makes it faster, softer and more special: a hand-tuned V8, 23-inch wheels and a cabin finished in Buchloe.',
    story: [
      ['4.4-litre V8', 'Alpina\u2019s own turbos and cooling give 621 hp and 800 Nm. Seven seats, and 0 to 100 km/h in 4.2 seconds.', '8-speed Switch-Tronic'],
      ['Alpina details', 'Classic 20-spoke forged wheels, a deeper front apron and four oval tailpipes. Quiet badges for those who know.', '23-inch Alpina Classic wheels'],
      ['Comfort+ mode', 'Air suspension and active roll stabilisation tuned by Alpina, from a soft cruise to sharp Sport+.', 'Integral Active Steering'],
      ['Lavalina leather', 'Hand-stitched Lavalina leather, Alpina blue stitching and a crystal-glass gear selector.', 'Panoramic Sky Lounge roof'],
      ['Live Cockpit', 'Two 12.3-inch screens with Alpina graphics, gesture control and Bowers & Wilkins sound.', 'Bowers & Wilkins Diamond'],
    ],
    specs: ic(7, ['4.4 L V8', 'twin-turbo'], 621, '@ 5,500 rpm', 'xDrive', 'all-wheel drive', '8-speed', 'Switch-Tronic', 4.2, 290, 'top speed'),
  },

  {
    id: 'urus',
    page: '#f0c20a', // the showroom turns this colour (no page colour = white)
    make: 'Lamborghini',
    model: 'Urus',
    year: 2019,
    mark: 'Urus',
    body: 'SUV',
    price: 218000,
    glb: '/models/urus.glb',
    finish: 'lacquer', // see finish.js
    front: 1,
    side: -1,
    about: 'The first Super SUV. A Lamborghini you can take to school, to the mountains or to the track, with room for five and their bags.',
    story: [
      ['650 hp twin-turbo V8', 'A 4.0-litre V8 with 850 Nm, 0 to 100 km/h in 3.6 seconds and a top speed of 305 km/h.', '8-speed automatic'],
      ['Supercar lines', 'A low roof, frameless doors and the Y-shaped lights of the Lamborghini family. Huge carbon-ceramic brakes behind 23-inch wheels.', 'Carbon-ceramic brakes'],
      ['ANIMA drive modes', 'Strada, Sport and Corsa on the road, plus Neve, Terra and Sabbia for snow, gravel and sand.', 'Rear-wheel steering'],
      ['Hand-stitched cabin', 'Leather and Alcantara with contrast stitching, sport seats and a red flip cover over the start button.', 'Bang & Olufsen 3D sound'],
      ['Three touch screens', 'Lamborghini Infotainment System III with two touch screens in the centre and a digital cluster.', 'Apple CarPlay'],
    ],
    specs: ic(5, ['4.0 L V8', 'twin-turbo'], 650, '@ 6,000 rpm', 'AWD', 'torque vectoring', '8-speed', 'automatic', 3.6, 305, 'top speed'),
  },

  {
    id: 'contgt',
    page: '#2d2825', // the showroom turns this colour (no page colour = white)
    make: 'Bentley',
    model: 'Continental GT Speed',
    year: 2025,
    mark: 'GT Speed',
    body: 'Coupe',
    price: 345000,
    glb: '/models/contgt.glb',
    finish: 'lacquer', // see finish.js
    front: 1,
    side: -1,
    about: 'The fastest Continental yet: a hand-built grand tourer with a plug-in hybrid V8 and 782 horsepower.',
    story: [
      ['782 hp hybrid V8', 'A 4.0-litre twin-turbo V8 and an electric motor give 782 hp and 1,000 Nm, 0 to 100 km/h in 3.2 seconds.', 'Up to 80 km electric range'],
      ['Long, low, hand-built', 'A new single-headlamp face, a long bonnet and muscular rear haunches, built by hand in Crewe.', 'Bentley Dynamic Ride'],
      ['Grip in all weather', 'All-wheel drive, all-wheel steering and an electronic limited-slip differential keep it planted.', 'Carbon-ceramic brakes'],
      ['Crafted cabin', 'Hand-stitched leather, open-pore veneers and knurled metal switches for four seats.', 'Diamond-knurled controls'],
      ['Rotating display', 'The dashboard turns to show a 12.3-inch touch screen, three analogue dials or a plain veneer.', 'Bang & Olufsen sound'],
    ],
    specs: ic(4, ['4.0 L V8', 'twin-turbo hybrid'], 782, 'combined', 'AWD', 'all-wheel steering', '8-speed', 'dual-clutch', 3.2, 335),
  },
  {
    id: 'cayman',
    page: '#5a6067', // the showroom turns this colour (no page colour = white)
    make: 'Porsche',
    model: '718 Cayman GT4',
    year: 2020,
    mark: 'GT4',
    body: 'Coupe',
    price: 102000,
    glb: '/models/cayman.glb',
    seat: -0.045, // eyes a little further from the wheel
    finish: 'liquid', // see finish.js
    front: 1,
    side: -1,
    about: 'A mid-engined sports car tuned on the Nürburgring: a free-revving flat-six, a manual gearbox and real downforce.',
    story: [
      ['414 hp flat-six', 'A naturally aspirated 4.0-litre flat-six sits behind the seats and revs to 8,000 rpm.', 'Mid-engine balance'],
      ['Six-speed manual', 'A short-throw manual gearbox with automatic rev-matching on the way down.', 'Mechanical limited-slip differential'],
      ['Real downforce', 'A working rear diffuser, a front splitter and a fixed rear wing press the car into the road.', 'Up to 50% more downforce'],
      ['Track chassis', 'Lowered sports suspension and parts taken from the 911 GT3 keep it flat through fast corners.', 'Porsche Active Suspension Management'],
      ['Driver first', 'A low seat, a small steering wheel and a central rev counter put everything in front of you.', 'Full bucket seats'],
    ],
    specs: ic(2, ['4.0 L flat-6', 'naturally aspirated'], 414, 'at 7,600 rpm', 'RWD', 'mid-engine', '6-speed', 'manual', 4.4, 304),
  },
  {
    id: 'gls',
    page: '#e4e2dc', // the showroom turns this colour (no page colour = white)
    make: 'Mercedes-Benz',
    model: 'GLS 450',
    year: 2021,
    mark: 'GLS 450',
    body: 'SUV',
    price: 76000,
    glb: '/models/gls.glb',
    finish: 'pearl', // see finish.js
    front: 1,
    side: -1,
    about: 'The S-Class of SUVs. Seven real seats, an air-sprung ride and a cabin as quiet as a limousine.',
    story: [
      ['Inline-six with EQ Boost', 'A 3.0-litre turbo six with 362 hp and a 48-volt boost for smooth, instant pulling power.', '9G-TRONIC automatic'],
      ['Long and elegant', 'At 5.2 metres long, the GLS stays graceful with clean sides and a long, straight roof line.', 'MULTIBEAM LED'],
      ['AIRMATIC suspension', 'Air springs level the car with any load and soften bumps for all three rows.', 'Active Distance Assist'],
      ['Seven real seats', 'Six-way power seats in the second row and a third row that adults can use, with their own USB ports.', 'Third-row seating'],
      ['MBUX', 'Two 12.3-inch screens, "Hey Mercedes" voice control and Burmester surround sound.', 'Burmester surround sound'],
    ],
    specs: ic(7, ['3.0 L I6', 'turbo + EQ Boost'], 362, '@ 5,500 rpm', '4MATIC', 'all-wheel drive', '9-speed', '9G-TRONIC', 6.2, 246),
  },
  {
    id: 'purosangue',
    page: '#8c0f19', // the showroom turns this colour (no page colour = white)
    make: 'Ferrari',
    model: 'Purosangue',
    year: 2023,
    mark: 'Purosangue',
    body: 'SUV',
    price: 400000,
    glb: '/models/purosangue.glb',
    seat: -0.08, // long bonnet: the seats sit further back (part of the car's length)
    finish: 'candy', // see finish.js
    front: 1,
    side: -1,
    coach: true,
    about: 'The first four-door Ferrari. A naturally aspirated V12 in front, four real seats and rear doors that open backwards.',
    story: [
      ['Naturally aspirated V12', 'A 6.5-litre V12 with 715 hp and no turbochargers. It revs past 8,000 rpm and reaches 100 km/h in 3.3 seconds.', '8-speed dual-clutch'],
      ['Welcome doors', 'The rear doors are hinged at the back and open by motor to 79 degrees, so all four seats are easy to reach.', 'Rear-hinged doors'],
      ['Active suspension', 'Electric motors in each damper keep the body flat in corners without anti-roll bars.', 'Four-wheel steering'],
      ['Four real seats', 'Four separate heated seats with the same sporty shape front and rear, and the biggest boot Ferrari has made.', '473-litre boot'],
      ['Two cockpits', 'The passenger gets a 10.2-inch screen of their own, showing almost everything the driver sees.', 'Burmester 3D sound'],
    ],
    specs: ic(4, ['6.5 L V12', 'naturally aspirated'], 715, '@ 7,750 rpm', 'AWD', 'four-wheel steering', '8-speed', 'dual-clutch', 3.3, 310, 'top speed'),
  },
  {
    id: 'roma',
    page: '#212227', // the showroom turns this colour (no page colour = white)
    make: 'Ferrari',
    model: 'Roma',
    year: 2020,
    mark: 'Roma',
    body: 'Coupe',
    price: 222600,
    glb: '/models/roma.glb',
    seat: -0.1, // long bonnet: the seats sit further back (part of the car's length)
    finish: 'liquid', // see finish.js
    front: 1,
    side: -1,
    about: 'La Nuova Dolce Vita. A slim front-engined coupe that looks back to the Ferrari grand tourers of the 1960s.',
    story: [
      ['612 hp twin-turbo V8', 'A 3.9-litre V8 sits behind the front axle and takes the Roma to 100 km/h in 3.4 seconds.', '8-speed dual-clutch'],
      ['Clean lines', 'No vents and no extra lines. The grille is cut from the same metal as the body, like a jewel.', 'Body-colour grille'],
      ['Active rear wing', 'A wing hidden under the rear window rises at speed and adds 95 kg of downforce at 250 km/h.', 'Side Slip Control 6.0'],
      ['Dual cockpit', 'Two cocoons, one for each front seat, split by a bridge with a metal gear gate like the old Ferraris.', '2+2 seats'],
      ['Digital cockpit', 'A curved 16-inch cluster and an 8.4-inch centre screen, run from touch pads on the steering wheel.', 'Apple CarPlay'],
    ],
    specs: ic(4, ['3.9 L V8', 'twin-turbo'], 612, '@ 5,750 rpm', 'RWD', 'rear transaxle', '8-speed', 'dual-clutch', 3.4, 320, 'top speed'),
  },
  {
    id: 'sf90',
    page: '#efc61c', // the showroom turns this colour (no page colour = white)
    make: 'Ferrari',
    model: 'SF90 Spider',
    year: 2021,
    mark: 'SF90',
    body: 'Spider',
    price: 558000,
    glb: '/models/sf90.glb',
    finish: 'pearl', // see finish.js
    front: 1,
    side: -1,
    about: 'A plug-in hybrid supercar with a folding hard top. A V8 and three electric motors send 986 hp to all four wheels.',
    story: [
      ['986 hp hybrid', 'A 4.0-litre twin-turbo V8 and three electric motors. 0 to 100 km/h takes 2.5 seconds.', '25 km on electricity'],
      ['Folding hard top', 'The aluminium roof opens in 14 seconds and takes only 100 litres of space above the engine.', 'Retractable hard top'],
      ['390 kg of downforce', 'Part of the tail drops at speed and presses the car down like a wing.', 'Shut-off Gurney flap'],
      ['Built around the driver', 'Two seats, a low dashboard and a visible V8 behind a glass cover.', 'Glass engine cover'],
      ['Eyes on the road', 'A curved 16-inch cluster, a head-up display and touch controls on the steering wheel.', 'Head-up display'],
    ],
    specs: ic(2, ['4.0 L V8', 'twin-turbo hybrid'], 986, 'combined', 'AWD', 'three electric motors', '8-speed', 'dual-clutch', 2.5, 340, 'top speed'),
  },
  {
    id: 'portofino',
    page: '#c9131c', // the showroom turns this colour (no page colour = white)
    make: 'Ferrari',
    model: 'Portofino',
    year: 2018,
    mark: 'Portofino',
    body: 'Convertible',
    price: 215000,
    glb: '/models/portofino.glb',
    seat: -0.1, // long bonnet: the seats sit further back (part of the car's length)
    finish: 'lacquer', // see finish.js
    front: 1,
    side: -1,
    about: 'A coupe and a convertible in one. The metal roof folds away in 14 seconds, even while you drive slowly.',
    story: [
      ['592 hp twin-turbo V8', 'A 3.9-litre V8 with 760 Nm moves the Portofino to 100 km/h in 3.5 seconds.', '7-speed dual-clutch'],
      ['Two cars in one', 'With the roof up it is a fastback coupe; with the roof down it is a proper open Ferrari.', 'Retractable hard top'],
      ['Third-generation E-Diff', 'An electronic differential works with the steering and stability systems to keep the grip.', 'Magnetic dampers'],
      ['Easy every day', 'Two small seats in the back, a useful boot and a wind deflector that calms the air.', '2+2 seats'],
      ['10.2-inch screen', 'A wide touch screen in the middle and a second display for the front passenger.', 'Passenger display'],
    ],
    specs: ic(4, ['3.9 L V8', 'twin-turbo'], 592, '@ 7,500 rpm', 'RWD', 'rear transaxle', '7-speed', 'dual-clutch', 3.5, 320, 'top speed'),
  },
  {
    id: 'laferrari',
    page: '#131316', // the showroom turns this colour (no page colour = white)
    make: 'Ferrari',
    model: 'LaFerrari',
    year: 2013,
    mark: 'LaFerrari',
    body: 'Hypercar',
    price: 1416000,
    glb: '/models/laferrari.glb',
    front: 1,
    side: -1,
    still: true, // licence: CC BY-NC-ND. Shown exactly as its author made it: nothing opens, no plates, no repaint
    about: 'The first hybrid Ferrari, and one of only 499 coupes built. A V12 and an electric motor together make 950 hp.',
    story: [
      ['950 hp V12 hybrid', 'A 6.3-litre V12 makes 789 hp on its own and an electric motor adds 161 more.', 'HY-KERS system'],
      ['Shaped by the wind', 'Active flaps and wings front and rear move by themselves to add or cut downforce.', 'Active aerodynamics'],
      ['Carbon-fibre tub', 'Four kinds of carbon fibre, laid by hand in the same department as the Formula 1 cars.', 'Carbon-ceramic brakes'],
      ['Fixed seat', 'The seat is part of the chassis. The pedals and the wheel move to fit the driver instead.', 'Tailored seat padding'],
      ['Race-style wheel', 'A squared-off steering wheel carries the main controls, with long shift paddles behind it.', 'Digital cluster'],
    ],
    specs: ic(2, ['6.3 L V12', 'hybrid'], 950, 'combined', 'RWD', 'mid-engine', '7-speed', 'dual-clutch', 2.9, 350, 'top speed'),
  },
  {
    id: 'm4',
    page: '#1b567d', // the showroom turns this colour (no page colour = white)
    make: 'BMW',
    model: 'M4 Competition',
    year: 2021,
    mark: 'M4',
    body: 'Coupe',
    price: 74700,
    glb: '/models/m4.glb',
    finish: 'matte', // see finish.js
    colour: '#1f4f70', // the model came without paint: Frozen Portimao Blue
    front: 1,
    side: -1,
    about: 'A straight-six coupe with a tall kidney grille, a carbon roof and 503 horsepower.',
    story: [
      ['503 hp straight-six', 'A 3.0-litre six with two turbochargers and 650 Nm, 0 to 100 km/h in 3.9 seconds.', '8-speed M Steptronic'],
      ['A face of its own', 'Tall frameless kidneys, wide arches, four exhaust pipes and a carbon-fibre roof.', 'Carbon-fibre roof'],
      ['M Drive Professional', 'Ten levels of traction control, a drift analyser and a lap timer for the track.', 'Active M differential'],
      ['M carbon bucket seats', 'Light seats with deep sides and lit M4 badges that hold you in fast corners.', 'Carbon seat shells'],
      ['Live Cockpit', 'A 12.3-inch cluster, a 10.25-inch screen and a head-up display made for M cars.', 'M head-up display'],
    ],
    specs: ic(4, ['3.0 L I6', 'twin-turbo'], 503, '@ 6,250 rpm', 'RWD', 'Active M differential', '8-speed', 'M Steptronic', 3.9, 250),
  },
  {
    id: 'defender',
    page: '#43474a', // the showroom turns this colour (no page colour = white)
    make: 'Land Rover',
    model: 'Defender 130 Outbound',
    year: 2024,
    mark: 'Defender',
    body: 'SUV',
    price: 85000,
    glb: '/models/defender.glb',
    cabinLight: 1.5, // black cabin under a full roof: the camera opens up more inside
    finish: 'satin', // see finish.js
    front: 1,
    side: -1,
    sideTrunk: 'right', // the gate is hinged on the right, seen from behind
    about: 'The longest Defender, set up for expeditions: five seats, a huge load space, a roof rack with a ladder and a bonnet that takes the mud.',
    story: [
      ['395 hp straight-six', 'A 3.0-litre turbo six with a 48-volt boost pulls the 5.4-metre Defender to 100 km/h in 6.6 seconds.', 'Mild hybrid'],
      ['Ready for expeditions', 'Roof rack, ladder, side gear carrier, raised air intake and a front protection bar.', 'Expedition roof rack'],
      ['Terrain Response 2', 'It picks the right settings for mud, sand, snow or rocks, and wades through 900 mm of water.', 'Air suspension'],
      ['Built to be washed', 'Hard-wearing seats, rubber floors and body metal left in plain sight on the dashboard.', 'Rubber floor mats'],
      ['Pivi Pro', 'An 11.4-inch touch screen with cameras that show the ground under the bonnet.', 'ClearSight ground view'],
    ],
    specs: ic(5, ['3.0 L I6', 'turbo mild hybrid'], 395, '@ 5,500 rpm', 'AWD', 'low range gearbox', '8-speed', 'automatic', 6.6, 191),
  },
];

// the brand sections of the collection, in order; a car belongs to the first brand its make starts with
export const BRANDS = [
  { name: 'Mercedes-Benz', logo: 'mercedes', test: /^Mercedes/, line: 'AMG, Maybach and the big SUVs' },
  { name: 'Ferrari', logo: 'ferrari', test: /^Ferrari/, line: 'V8s, V12s and hybrids from Maranello' },
  { name: 'Rolls-Royce', logo: 'rollsroyce', test: /^Rolls/, line: 'Built by hand at Goodwood' },
  { name: 'BMW', logo: 'bmw', test: /^BMW/, line: 'M and Alpina' },
  { name: 'Lamborghini', logo: 'lamborghini', test: /^Lamborghini/, line: 'From Sant\u2019Agata Bolognese' },
  { name: 'Bentley', logo: 'bentley', test: /^Bentley/, line: 'Grand tourers from Crewe' },
  { name: 'Aston Martin', logo: 'astonmartin', test: /^Aston/, line: 'British grand touring' },
  { name: 'Porsche', logo: 'porsche', test: /^Porsche/, line: 'Sports cars from Stuttgart' },
  { name: 'Land Rover', logo: 'landrover', test: /^Land Rover/, line: 'Made for any road, and no road' },
];

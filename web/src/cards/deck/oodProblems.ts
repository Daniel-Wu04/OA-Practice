import type { Card } from '@lp/shared';

export const oodProblems: Card[] = [
  {
    id: 'ood-interview-steps',
    topic: 'design-problems',
    question: 'An interviewer says "design a parking lot" in an object-oriented design round. In what order should you work?',
    answer:
      'Clarify first, then objects, relationships, methods, a walk-through, and extensions last.\nClarify requirements and scope first (which vehicles, how many levels, is there payment?) so you do not design the wrong system.\nThen name the core objects, decide how they relate (has-a, is-a) and give each class its main methods.\nWalk one use case, such as a car entering and leaving, through the classes to catch gaps. Extensions and patterns come last, only where a need shows up.',
    right: 'Clarify scope, name core objects, relate them, add main methods, walk a use case, then extensions',
    wrong: [
      'Write the classes in code, ask about requirements, then draw how the classes relate to each other',
      'Pick the design patterns to use, then name the objects, then clarify what the system must do',
      'Discuss extensions and scaling, then name the objects, then clarify the requirements last',
    ],
  },
  {
    id: 'ood-nouns-and-verbs',
    topic: 'design-problems',
    question: 'Given a written problem statement, what is a quick first way to find candidate classes and methods?',
    answer:
      'Nouns suggest classes and attributes, verbs suggest methods; then prune.\nUnderline the nouns and verbs. Nouns (lot, level, spot, ticket) are candidate classes or attributes; verbs (park, pay, leave) are candidate methods.\nPrune: a noun with no state or behaviour of its own, such as "system", or a detail like "colour" that is just a value, is dropped or becomes an attribute.\nIt gives a starting list, not the design: each remaining class should still have one clear job, so they are not merged into one big class.',
    right: 'Nouns suggest classes and attributes, verbs suggest methods; then drop nouns with no state or behaviour',
    wrong: [
      'Verbs suggest classes and nouns suggest methods; then keep only the words that appear more than once',
      'Nouns suggest classes and verbs suggest methods; then keep every noun, so nothing in the text is lost',
      'Nouns suggest classes and verbs suggest methods; then merge them all into one main class for simplicity',
    ],
  },
  {
    id: 'ood-parking-lot-classes',
    topic: 'design-problems',
    question: 'A basic parking lot: vehicles enter, get a ticket, park, pay and leave. Which set of core classes is a sensible start?',
    answer:
      'ParkingLot, Level, ParkingSpot, Vehicle, Ticket, plus a Payment or rate class.\nEach has state and behaviour of its own: a spot knows its size and whether it is free; a ticket records which vehicle is in which spot and since when, so the fee can be worked out.\nA Vehicle is the same car on every visit, so one visit\u2019s entry time belongs on a Ticket, not on Vehicle. Without ParkingSpot there is nothing to assign.\nDrivers\u2019 personal details are out of scope unless asked for, and one class holding everything leaves no design to discuss.',
    right: 'ParkingLot, Level, ParkingSpot, Vehicle, Ticket, and a Payment or rate class',
    wrong: [
      'ParkingLot, Level, ParkingSpot, Vehicle and Payment, with the entry time kept on Vehicle',
      'ParkingLot, Vehicle, Ticket, Driver, DriverAddress and DriverPhone',
      'One ParkingLot class that holds every spot, car, ticket and payment in dicts',
    ],
  },
  {
    id: 'ood-parking-lot-who-finds-spot',
    topic: 'design-problems',
    question: 'In a parking lot design, which class should own find_spot(vehicle), the method that picks a free spot for an arriving vehicle?',
    answer:
      'The ParkingLot, or each Level, because it holds the collection of spots.\nPut behaviour with the data it needs (often called the information expert rule): finding a free spot means looking across many spots, and only the lot or level sees them all.\nA Vehicle or Ticket would have to reach into the lot\u2019s spots from outside. A single ParkingSpot can say whether a vehicle fits it, but it cannot see the other spots.',
    right: 'ParkingLot or Level, since it holds the spots and can see which ones are free',
    wrong: [
      'Vehicle, since the vehicle is the one that needs a spot and it knows its own size',
      'Ticket, since a ticket is created each time a vehicle is given a spot',
      'ParkingSpot, since each spot can check by itself whether it is free',
    ],
  },
  {
    id: 'ood-parking-lot-vehicle-sizes',
    topic: 'design-problems',
    question:
      'Motorcycles, cars and trucks need small, medium and large spots, and otherwise behave the same. How should vehicle and spot size be modelled?',
    answer:
      'A Size enum (a fixed set of named values; in Python, class Size(Enum) with SMALL, MEDIUM, LARGE) on both Vehicle and ParkingSpot, and a fits(vehicle) method on ParkingSpot that compares them.\nThe types differ only in data, so a field is enough. A subclass per vehicle type earns its place only when the types behave differently.\nAn enum also rules out the typos that free-text labels allow, and separate lots would change the requirement rather than model it.',
    right: 'A Size enum on both Vehicle and ParkingSpot, with a fits(vehicle) check on the spot',
    wrong: [
      'Motorcycle, Car and Truck subclasses that differ only in the size string each one returns',
      'A free-text size label on each vehicle, compared with the label painted on the spot',
      'Separate lots for each size, so code never has to compare a vehicle with a spot',
    ],
  },
  {
    id: 'ood-elevator-controller',
    topic: 'design-problems',
    question:
      'A building has four elevators. When someone presses the up button on floor 7, which class should decide which elevator answers the call?',
    answer:
      'A separate ElevatorController (or dispatcher) that receives every hall call (a button press on a floor) and sees every elevator\u2019s floor, direction and list of stops.\nChoosing well needs the whole picture: one Elevator knows only about itself, so several might answer one call, or none. A Button or Floor only reports where a call came from and should stay that simple.\nEach Elevator still owns moving itself and its own stop list; the controller only assigns calls.',
    right: 'A separate controller (dispatcher) that sees every elevator\u2019s floor and direction',
    wrong: [
      'Each Elevator on its own, answering the call when it happens to be the nearest one',
      'The hall Button, by picking the elevator that is nearest to its own floor',
      'The Floor, by keeping a queue of the elevators that are due to stop there',
    ],
  },
  {
    id: 'ood-vending-machine-states',
    topic: 'design-problems',
    question: 'What states does a simple vending machine move through, and what do those states decide?',
    answer:
      'Idle (waiting for money), HasMoney (coins inserted), Dispensing (handing over an item) and OutOfStock (nothing left to sell).\nThe current state decides which actions are legal. For example, select() works only in HasMoney, and insert_coin() is refused while Dispensing or OutOfStock.\nNaming the states makes each rule explicit instead of scattering flag checks through every method. The states describe the machine, not each product or its price.',
    right: 'Idle, has money, dispensing and out of stock; each decides which actions are allowed',
    wrong: [
      'Idle, has money, dispensing and out of stock; every action is allowed in every state',
      'One state per product in the machine; each state decides that product\u2019s price',
      'Only on and off; the money and stock are checked again inside every method',
    ],
  },
  {
    id: 'ood-library-book-vs-copy',
    topic: 'design-problems',
    question: 'A library owns three copies of the same title, each lent out separately. How should books be modelled?',
    answer:
      'Two classes. Book holds what all copies share: title, author and ISBN (the standard number that identifies a published edition). BookCopy is one physical item: its own barcode, its loan status and a link to its Book.\nA loan then points at one BookCopy, so you know exactly which copy is out and who has it.\nA count on Book cannot say which copy is late; repeating the title on every copy or loan stores the same facts many times, so they can drift apart.',
    right: 'A Book for title, author and ISBN, and a BookCopy per physical item with its own loan status',
    wrong: [
      'One Book class with a copies count that drops by one each time any copy of it is lent out',
      'Three Book objects, each repeating the title, author and ISBN, one for every physical copy',
      'Only a Loan class, which stores the title, author and ISBN again on every single loan record',
    ],
  },
  {
    id: 'ood-deck-of-cards',
    topic: 'design-problems',
    question:
      'You are designing a deck of cards that many card games will reuse. Where should one game\u2019s rules, such as blackjack scoring, live?',
    answer:
      'In a separate game class, such as Blackjack, that uses the general parts.\nCard holds a suit and a rank, each an enum (a fixed set of named values); Deck holds the cards and can shuffle and deal; Hand holds one player\u2019s cards.\nNone of them knows any game\u2019s rules, so the same parts serve poker or solitaire. Scoring in Card, in Deck or in a Card subclass ties the shared parts to one game.',
    right: 'In a separate game class, such as Blackjack, that uses Card, Deck and Hand',
    wrong: [
      'In Card, so that every card knows its own blackjack points value',
      'In Deck, so that shuffle() and deal() can apply the scoring as cards go out',
      'In a Card subclass for each game, such as BlackjackCard and PokerCard',
    ],
  },
  {
    id: 'ood-association-aggregation-composition',
    topic: 'design-problems',
    question: 'Association, aggregation and composition describe how tightly one object is tied to another. What separates them?',
    answer:
      'Composition: the part cannot outlive the whole. A House owns its Rooms; when the house goes, its rooms go too.\nAggregation: the whole holds parts that can exist on their own. A Team has Players, and a player still exists if the team is disbanded.\nAssociation: the loosest link, two objects that merely know each other, such as a Doctor and a Patient (strictly, the other two are stronger kinds of association).\nNone of the three is inheritance, and none depends on how many parts there are.',
    right: 'Composition: part dies with the whole. Aggregation: part can exist alone. Association: they only know each other',
    wrong: [
      'Aggregation: part dies with the whole. Composition: part can exist alone. Association: they only know each other',
      'Composition: part dies with the whole. Aggregation: part can exist alone. Association: one inherits from the other',
      'They differ only in the number of parts: one for association, a few for aggregation, many for composition',
    ],
  },
  {
    id: 'ood-enum-vs-subclass',
    topic: 'design-problems',
    question:
      'In a payroll system, full-time staff get a monthly salary and contractors are paid by the hour. Each person also belongs to a department (sales, engineering or support) that is only a label. What should be subclasses and what an enum?',
    answer:
      'Use a field or an enum (a fixed set of named values) when types differ only in a label or data; use subclasses, or a strategy object (a swappable behaviour object), when they behave differently.\nPay type changes how pay() works, so each kind gets its own class with its own pay(). Department changes no behaviour, so an enum is enough.\nA class per pair multiplies the classes; plain strings invite typos and repeated checks; an enum for pay type pushes an if/elif into pay() that grows with each new pay type.',
    right: 'Pay type: subclasses or a strategy, as pay() differs. Department: an enum, as it is just a label',
    wrong: [
      'Department: a subclass per team. Pay type: an enum, with pay() checking it in one long if/elif',
      'Both as subclasses: one class for each department and pay type pair, such as SalesContractor',
      'Both as plain strings, compared by name in every method where the pay or department matters',
    ],
  },
];

import type { Card } from '@lp/shared';

export const designPatterns: Card[] = [
  {
    id: 'ptn-three-families',
    topic: 'design-patterns',
    question: 'Classic design patterns fall into three families. What are they, and what does each one deal with?',
    answer:
      'Creational patterns deal with how objects are made (for example Builder).\nStructural patterns deal with how objects are put together into bigger structures (for example Adapter).\nBehavioural patterns deal with how objects divide work and talk to each other (for example Observer).',
    right: 'Creational: making objects. Structural: composing objects. Behavioural: how objects share work and talk',
    wrong: [
      'Creational: composing objects. Structural: making objects. Behavioural: how objects share work and talk',
      'Creational: making objects. Structural: storing objects. Behavioural: testing how objects behave',
      'Functional: making objects. Structural: composing objects. Concurrent: how objects share work and talk',
    ],
  },
  {
    id: 'ptn-singleton',
    topic: 'design-patterns',
    question: 'What does the Singleton pattern guarantee, and what is its main cost?',
    answer:
      'A class has exactly one instance, reached from anywhere through one access point (such as Config.instance()).\nThe cost: it is global state in disguise. Any code can read or change it, dependencies stop showing in method signatures, tests leak state into each other, and swapping in a fake is awkward.\nThe calls themselves are no slower. Often it is simpler to create one object at start-up and pass it in (dependency injection: handing objects what they need).',
    right: 'One instance with a global access point; the cost is hidden global state that hurts testing',
    wrong: [
      'One instance per caller, made on demand; the cost is the memory used by all the copies',
      'One instance with a global access point; the cost is slower calls to that instance\u2019s methods',
      'A fresh instance on every call; the cost is extra work for the garbage collector',
    ],
  },
  {
    id: 'ptn-factory-method',
    topic: 'design-patterns',
    question:
      'Code must create an email, SMS or push notification object from a type chosen at run time, and callers must not name the concrete classes. Which pattern fits?',
    answer:
      'Factory Method: one creation method takes the type and returns the matching Notification subclass, so callers only ever see Notification.\nA new channel is one new class plus one new entry in the factory; callers are untouched.\nBuilder, the closest miss, assembles one complex object step by step; it does not choose which class to make. Singleton limits a class to one instance; Decorator adds behaviour to an existing object.\n(Strictly, Factory Method is a method that subclasses override; one function that maps a type to a class is often called a simple factory. Both hide the concrete classes.)',
    right: 'Factory Method',
    wrong: ['Builder', 'Singleton', 'Decorator'],
  },
  {
    id: 'ptn-builder',
    topic: 'design-patterns',
    question:
      'An HttpRequest class has ten optional settings (headers, timeout, retries and more), and its constructor takes all ten, though most callers set only two or three. Which pattern fits?',
    answer:
      'Builder: a separate builder object collects the settings one call at a time, then makes the finished object: RequestBuilder(url).timeout(5).retries(3).build().\nCallers set only what they need, each setting is named where it is used, and build() can check the settings together before the object exists.\nFactory Method, the closest miss, decides which class to create; it does not help set many options on one object.\nIn Python, keyword arguments with defaults often do this job; Builder matters most in Java, which has no named arguments.',
    right: 'Builder',
    wrong: ['Factory Method', 'Adapter', 'Observer'],
  },
  {
    id: 'ptn-strategy',
    topic: 'design-patterns',
    question:
      'Checkout accepts card, bank transfer and gift card payments, chosen by the customer at run time, and adding a new payment method must not mean editing the Checkout class. Which pattern fits?',
    answer:
      'Strategy: each payment method is its own class with pay(amount), all sharing one PaymentMethod base class (an interface in Java). Checkout holds one and calls pay() without knowing which it is.\nA new payment method is a new class; Checkout is not edited.\nState, the closest miss, also swaps behaviour objects, but there the object switches state by itself as events happen; here the customer picks the method and it stays put.\nObserver broadcasts changes to listeners; Singleton limits a class to one instance.',
    right: 'Strategy',
    wrong: ['State', 'Observer', 'Singleton'],
  },
  {
    id: 'ptn-observer',
    topic: 'design-patterns',
    question:
      'When a stock\u2019s price changes, a chart, an alert and a log must each react, and the Stock class must not know about any of them by name. Which pattern fits?',
    answer:
      'Observer: Stock keeps a list of subscribers (observers) and, when the price changes, calls update(price) on each. The chart, the alert and the log each subscribe themselves.\nStock knows only that its subscribers have update(), so listeners can be added or removed without editing it.\nStrategy, the closest miss, gives an object one swappable algorithm to call; it does not announce changes to many listeners.\nDecorator wraps one object to add behaviour; Factory Method chooses which class to create.',
    right: 'Observer',
    wrong: ['Strategy', 'Decorator', 'Factory Method'],
  },
  {
    id: 'ptn-decorator',
    topic: 'design-patterns',
    question:
      'A coffee shop sells coffee with any mix of extras (milk, sugar, syrup), each adding to cost() and description(). A subclass per combination would explode, and code that takes a Beverage must keep working. Which pattern fits?',
    answer:
      'Decorator: each extra is a class that wraps a Beverage and is itself a Beverage. Milk(Sugar(Coffee())).cost() adds each extra\u2019s price to the cost of what it wraps.\nAny mix is built at run time from one small class per extra, and callers still see a single Beverage.\nAdapter, the closest miss, also wraps an object, but to change its interface (the methods it offers); a decorator keeps the same interface and adds behaviour.\nFacade simplifies a whole subsystem; Singleton limits a class to one instance.',
    right: 'Decorator',
    wrong: ['Adapter', 'Facade', 'Singleton'],
  },
  {
    id: 'ptn-adapter',
    topic: 'design-patterns',
    question:
      'A third-party geocoding library (it turns addresses into map coordinates) does what you need, but its method names and argument shapes differ from the Geocoder interface the rest of your code already calls. Which pattern fits?',
    answer:
      'Adapter: a small class that offers your Geocoder methods and, inside, translates each call into the library\u2019s method names and argument shapes.\nYour code keeps calling Geocoder; only the adapter knows the library, so replacing the library later means writing one new adapter.\nFacade, the closest miss, gives one simple entry point to a complicated subsystem; it designs a new interface rather than matching one your code already uses.\nDecorator keeps an interface and adds behaviour; Observer broadcasts changes to listeners.',
    right: 'Adapter',
    wrong: ['Facade', 'Decorator', 'Observer'],
  },
  {
    id: 'ptn-facade',
    topic: 'design-patterns',
    question:
      'Starting a video conversion takes six calls across four classes (decoder, scaler, encoder, file writer) in exactly the right order, and every caller repeats them. Which pattern fits?',
    answer:
      'Facade: one class with a simple method, such as convert(src, dest, format), that makes the six calls in the right order.\nCallers depend on one entry point instead of four classes, and the order lives in one place. The parts stay available for callers that need finer control.\nAdapter, the closest miss, makes an existing class fit an interface your code already expects; a facade creates a new, simpler interface over many classes.\nObserver broadcasts changes to listeners; Singleton limits a class to one instance.',
    right: 'Facade',
    wrong: ['Adapter', 'Observer', 'Singleton'],
  },
  {
    id: 'ptn-state',
    topic: 'design-patterns',
    question:
      'In a vending machine class, insert_coin(), select() and dispense() each begin with an if/elif on self.status (idle, has money, dispensing), and every new status means editing all three. Which pattern fits?',
    answer:
      'State: each status becomes a class (Idle, HasMoney, Dispensing) with its own insert_coin(), select() and dispense(). The machine holds the current state object and passes every call to it; the state object moves the machine on to the next state.\nEach state\u2019s rules sit together, and a new state is a new class rather than an edit to every method.\nStrategy, the closest miss, also holds a swappable object, but the caller picks it and it normally stays put; here the machine switches by itself as events happen.\nObserver broadcasts changes to listeners; Factory Method chooses which class to create.',
    right: 'State',
    wrong: ['Strategy', 'Observer', 'Factory Method'],
  },
  {
    id: 'ptn-command',
    topic: 'design-patterns',
    question: 'A text editor needs undo and redo for typing, deleting and formatting. Which pattern fits, and how is it usually used?',
    answer:
      'Command: each action (type, delete, bold) is an object that knows how to do itself, execute(), and how to reverse itself, undo().\nThe editor runs a command and pushes it on an undo stack. Undo pops it, calls undo() and pushes it on a redo stack; redo does the reverse. A new action clears the redo stack.\nObserver only announces changes, and Strategy picks one algorithm and keeps it; a single saved copy of the text gives one level of undo and no redo.',
    right: 'Command: each action becomes an object with execute() and undo(), pushed onto an undo stack',
    wrong: [
      'Observer: each action notifies the document, which reverses the last change when asked',
      'Strategy: each action is an algorithm the editor picks once at start-up and then keeps',
      'Singleton: one global Editor object keeps a single copy of the text from before the last action',
    ],
  },
  {
    id: 'ptn-strategy-vs-state',
    topic: 'design-patterns',
    question: 'Strategy and State both give an object a swappable behaviour object that it forwards calls to. What is the difference?',
    answer:
      'Who swaps the behaviour object, and when.\nStrategy: the client (the code using the object) chooses the algorithm, such as a payment method or a sort order, and it normally stays for the whole job.\nState: the object moves itself from one state object to the next as events happen (Idle, then HasMoney, then Dispensing); often the state objects choose the next state.\nBoth swap at run time, and in State only the current state object handles each call.',
    right: 'Strategy: the caller picks it and it usually stays. State: the object switches it as things happen',
    wrong: [
      'State: the caller picks it and it usually stays. Strategy: the object switches it as things happen',
      'Strategy: chosen at compile time. State: chosen at run time. Otherwise they are the same pattern',
      'Strategy holds one behaviour object; State holds one per state and calls all of them on each event',
    ],
  },
];

import type { Card } from '@lp/shared';

export const designPrinciples: Card[] = [
  {
    id: 'prin-single-responsibility',
    topic: 'design-principles',
    question:
      'A SalesReport class adds up the month\u2019s sales, formats the result as HTML and emails it to managers. Which principle does it break, and what is the fix?',
    answer:
      'Single responsibility principle: a class should have one reason to change.\nThis one changes when the sums change, when the layout changes and when the mail setup changes: three reasons, so an edit for one risks breaking the others.\nSplit it into a calculator, a formatter and a sender, with a small coordinator calling them in order.\nOne method doing three jobs still has three reasons to change; copying or subclassing the class keeps the jobs tangled together.',
    right: 'Single responsibility: split it into classes that compute, format and send, each with one job',
    wrong: [
      'Single responsibility: put all three steps in one long method, so the class has one entry point',
      'Open/closed: copy the class each time the HTML layout or the email settings must change',
      'Liskov substitution: make a subclass of the report for each of its three jobs',
    ],
  },
  {
    id: 'prin-open-closed',
    topic: 'design-principles',
    question:
      'A function area(shape) has an if/elif chain on shape.kind ("circle", "square", and so on), and each new shape means editing that chain. Which principle does it break, and what is the usual fix?',
    answer:
      'Open/closed principle: code should be open for extension (new behaviour can be added) and closed for modification (working code is not edited to add it).\nHere every new shape means editing, and retesting, the same function. Instead, each shape class implements area() itself and callers just call shape.area() (polymorphism: one call, behaviour chosen by the object\u2019s class).\nA new shape is then a new class, and code that already works stays untouched. A catch-all else, a moved chain or a different way of passing the kind all still need an edit per shape.',
    right: 'Open/closed: give each shape class its own area() method, so a new shape is just a new class',
    wrong: [
      'Open/closed: add a final else branch that handles any shape kind not yet listed in the chain',
      'Single responsibility: move the if/elif chain into its own module, so only that file changes',
      'Dependency inversion: pass the kind string into area() instead of reading it from shape',
    ],
  },
  {
    id: 'prin-liskov-substitution',
    topic: 'design-principles',
    question:
      'Square extends Rectangle, and setting a square\u2019s width also sets its height. A function that sets width 5 and height 4 on a Rectangle and expects area 20 gets 16 when handed a Square. Which principle is broken?',
    answer:
      'Liskov substitution principle: an object of a subclass must work anywhere its parent is expected, without the caller noticing the difference.\nA Rectangle lets width and height change independently; Square breaks that promise, so correct Rectangle code gets a wrong answer. Being a square in maths does not make it a safe subclass in code.\nFix: do not make Square a subclass of Rectangle; let both implement a common Shape with area(), or make shapes immutable (fixed once built).\nStoring a size and computing an area is one job, and nothing is written twice, so the other principles are not the problem.',
    right: 'Liskov substitution: a Square breaks code that was written for a Rectangle',
    wrong: [
      'None: a square is a rectangle in maths, so Square as a subclass is correct',
      'Single responsibility: Square both stores its size and works out its own area',
      'Don\u2019t repeat yourself: Square repeats the size logic Rectangle already has',
    ],
  },
  {
    id: 'prin-interface-segregation',
    topic: 'design-principles',
    question:
      'A Machine interface declares print(), scan() and fax(). A cheap printer that can only print must still implement scan() and fax(), and makes them raise errors. Which principle is broken, and what is the fix?',
    answer:
      'Interface segregation principle: no class should be forced to implement, or callers to depend on, methods it does not use. Many small interfaces beat one large one.\nSplit Machine into Printer, Scanner and Fax. The cheap printer implements Printer only; an office machine implements all three. (In Python each is a small abc.ABC class, and a class may inherit several.)\nEmpty or error-raising methods hide the problem: a caller still sees fax() and expects it to work. A helper or a reversed dependency leaves the oversized interface in place.',
    right: 'Interface segregation: split Machine into Printer, Scanner and Fax, and implement only what fits',
    wrong: [
      'Interface segregation: keep Machine as it is, and give scan() and fax() empty bodies that do nothing',
      'Single responsibility: move print(), scan() and fax() into one helper the printer calls',
      'Dependency inversion: make Machine depend on the cheap printer, not the other way round',
    ],
  },
  {
    id: 'prin-dependency-inversion',
    topic: 'design-principles',
    question:
      'OrderService, which holds the business rules, creates and calls a concrete DatabaseWriter class directly. What does the dependency inversion principle say should change?',
    answer:
      'High-level code (the business rules) should not depend on low-level details (how data is stored); both should depend on an abstraction.\nOrderService talks to an OrderStore interface (in Python, an abc.ABC class with abstract methods), and DatabaseWriter is one implementation of it.\nThe "inversion": the detail now depends on an abstraction the high-level code owns, so storage can be swapped for a file or a test fake without touching OrderService.\nIt does not mean the low-level class calls the high-level one; inheriting or copying the code ties OrderService to it even more tightly.',
    right: 'Both depend on an abstraction: OrderService uses an OrderStore interface; DatabaseWriter implements it',
    wrong: [
      'DatabaseWriter should create and call OrderService instead, so the dependency points the other way',
      'OrderService should inherit from DatabaseWriter, so that the storage methods become part of it',
      'OrderService should copy the DatabaseWriter code into itself, so there is no dependency left',
    ],
  },
  {
    id: 'prin-dependency-injection',
    topic: 'design-principles',
    question: 'ReportB is handed its database object, while ReportA builds its own. What does passing it in buy you?',
    code: `class ReportA:
    def __init__(self):
        self.db = Database("prod-db-host")

class ReportB:
    def __init__(self, db):
        self.db = db`,
    answer:
      'Tests can pass in a fake, and the real database can be swapped without editing the class.\nThis is dependency injection: an object is handed the things it depends on instead of creating them itself.\nReportA is welded to one real database, so every test of it needs that database running. ReportB works with anything that behaves like a database: a test passes a small in-memory fake, and production passes the real one.\nIt changes who builds the dependency, not speed or access: Python does not make arguments read-only, and someone still has to create the database and pass it in.',
    right: 'Tests can pass in a fake database, and the real one can be swapped without editing the class',
    wrong: [
      'It runs faster, because the database gets built once at import time instead of once per report',
      'Python makes a passed-in object read-only, so the report can no longer change the database',
      'Every class now shares one database object automatically, with no setup code anywhere',
    ],
  },
  {
    id: 'prin-coupling-cohesion',
    topic: 'design-principles',
    question: 'Good designs aim for low coupling and high cohesion. What do coupling and cohesion mean?',
    answer:
      'Coupling: how much one module (a class, file or package) depends on the inside details of another. Low coupling means a change in one rarely forces a change in the other.\nCohesion: how closely the things inside one module belong together. High cohesion means the module has one clear purpose.\nAim for both: each class does one job well and talks to others through a few stable methods. Neither is a count of classes, lines or libraries.',
    right: 'Coupling: how much a module relies on another\u2019s details. Cohesion: how well its own parts belong together',
    wrong: [
      'Cohesion: how much a module relies on another\u2019s details. Coupling: how well its own parts belong together',
      'Coupling: how many classes a module contains. Cohesion: how many lines of code each class has',
      'Coupling: how many modules use one shared library. Cohesion: how consistently code is formatted',
    ],
  },
  {
    id: 'prin-composition-over-inheritance',
    topic: 'design-principles',
    question:
      'A game has a Character subclass for every mix of abilities: FlyingCharacter, SwimmingCharacter, FlyingSwimmingCharacter, and so on. Each new ability doubles the number of classes. What is the better design?',
    answer:
      'Favour composition over inheritance: build behaviour from small parts the object holds, instead of a subclass for every combination.\nWith n abilities, subclassing needs up to 2ⁿ classes; composition needs n ability classes, mixed per character, even while the game runs.\nA class per combination grows the same way whatever its parents; one base class with every ability makes each character carry code it does not use; copied code must be fixed in many places.',
    right: 'Composition: Character holds small ability objects, such as Fly and Swim, combined per character',
    wrong: [
      'One base class that has every ability, with flags to switch off the ones a character lacks',
      'Multiple inheritance: keep a class per combination, but let each one inherit from several parents',
      'Copy the shared ability code into each subclass, so that every class stays independent',
    ],
  },
  {
    id: 'prin-law-of-demeter',
    topic: 'design-principles',
    question: 'ship_to() reaches through four objects to get a city name. Which principle does this break, and what is the usual fix?',
    code: `class Checkout:
    def ship_to(self, order):
        city = order.customer.address.city.name
        return "Ship to " + city`,
    answer:
      'Law of Demeter (principle of least knowledge): a method should talk only to its direct collaborators (its own fields, its parameters, objects it creates), not to their insides.\nThe chain ties Checkout to how Order, Customer, Address and City are built, so a change to any of them breaks Checkout.\nAsk the object you hold to do the work: order.shipping_city(), which asks its customer, and so on down.\nCatching errors, splitting the chain into steps or subclassing Order all leave the same knowledge in Checkout.',
    right: 'Law of Demeter: ask order for what you need, such as order.shipping_city(), and let it delegate',
    wrong: [
      'Law of Demeter: wrap the chain in a try block so that a missing address cannot crash ship_to()',
      'Single responsibility: split ship_to() into four methods, one for each step of the chain',
      'Open/closed: subclass Order so the chain can be extended with new fields when needed',
    ],
  },
  {
    id: 'prin-dry',
    topic: 'design-principles',
    question:
      'The rule "an email address must contain an @" is written out in the signup form, the profile page and the import script. A bug in it was fixed in only two of the three. Which principle was broken, and what is the fix?',
    answer:
      'Don\u2019t repeat yourself (DRY): each piece of knowledge, such as a rule, should have one home in the code.\nCopies of one rule drift apart: here a bug was fixed in two and lives on in the third. Put the check in one function, such as is_valid_email(), and call it from all three places.\nComments or one class per copy still leave three versions to keep in step, and a bug that survives in one copy costs more than one extra jump to read the function.',
    right: 'Don\u2019t repeat yourself: put the rule in one function and call it from all three places',
    wrong: [
      'Don\u2019t repeat yourself: add a comment at each copy that points to the other two copies',
      'Single responsibility: give each of the three places its own email validation class',
      'Keep it simple: leave the copies, so each place reads on its own without jumping away',
    ],
  },
];

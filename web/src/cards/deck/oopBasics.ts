import type { Card } from '@lp/shared';

export const oopBasics: Card[] = [
  {
    id: 'oop-class-vs-object',
    topic: 'oop-basics',
    question: 'What is the difference between a class and an object?',
    answer:
      'A class is the blueprint: it declares the attributes (data) and methods (functions) its objects will have.\nAn object, also called an instance, is one thing built from that blueprint, with its own values for those attributes (its state).\nDog is a class; Dog("Rex") and Dog("Fido") are two separate objects of it. The class describes its objects; it does not store a list of them.',
    right: 'A class is the blueprint; an object is one instance built from it, with its own state',
    wrong: [
      'An object is the blueprint; a class is one instance built from it, with its own state',
      'A class is a collection that stores every object of one kind, like a list',
      'They are two names for the same thing, and Python uses them interchangeably',
    ],
  },
  {
    id: 'oop-four-pillars',
    topic: 'oop-basics',
    question: 'Object-oriented programming (OOP) is usually summed up by four core ideas, often called its pillars. What are they?',
    answer:
      'Encapsulation, abstraction, inheritance and polymorphism.\nEncapsulation: an object guards its own data behind its methods.\nAbstraction: callers see what an object does, not how it does it.\nInheritance: a class reuses and extends another class.\nPolymorphism: one call works on objects of different classes, each responding in its own way.',
    right: 'Encapsulation, abstraction, inheritance and polymorphism',
    wrong: [
      'Encapsulation, abstraction, inheritance and recursion',
      'Encapsulation, modularity, polymorphism and compilation',
      'Abstraction, inheritance, polymorphism and iteration',
    ],
  },
  {
    id: 'oop-encapsulation',
    topic: 'oop-basics',
    question:
      'A BankAccount class has a balance attribute, and code all over the app changes it directly with account.balance -= amount. Some balances have gone below zero. Which OOP idea is missing, and what is the fix?',
    answer:
      'Encapsulation: an object keeps its data behind its own methods, so it can enforce its own rules.\nIf withdraw() is the only way to lower the balance, the "never below zero" check lives in one place and cannot be skipped.\nJava would mark balance private; Python has no such keyword, so name it _balance (a leading underscore means internal, by convention) and offer deposit() and withdraw().\nSubclasses or caller-supplied functions still leave balance open to everyone; separate copies would no longer be one balance.',
    right: 'Encapsulation: hide balance and change it only through withdraw(), which checks the rule',
    wrong: [
      'Inheritance: add a subclass for each account type that overrides the balance attribute',
      'Polymorphism: let every caller pass in its own function for updating the balance',
      'Encapsulation: give each caller its own copy of the balance so their changes cannot clash',
    ],
  },
  {
    id: 'oop-abstraction-vs-encapsulation',
    topic: 'oop-basics',
    question: 'Abstraction and encapsulation are often confused. What is the difference?',
    answer:
      'Abstraction is about the what: give callers a simple view, such as car.start(), and leave out details they do not need.\nEncapsulation is about the how: keep the data and the steps inside the object, and let only its own methods change them.\nThey work together: the abstraction is the outside view, and encapsulation protects the inside. Neither is limited to abstract classes or private fields, and neither is a language-specific name.',
    right: 'Abstraction shows callers only what an object does; encapsulation hides and guards how it does it',
    wrong: [
      'Abstraction hides and guards how an object works; encapsulation shows callers only what it can do',
      'They are one idea; abstraction is the Java name for it and encapsulation the Python name',
      'Abstraction means using abstract classes; encapsulation means marking every field private',
    ],
  },
  {
    id: 'oop-inheritance-is-a',
    topic: 'oop-basics',
    question: 'Dog inherits from Animal. What relationship does that model, and what does Dog get from Animal?',
    answer:
      'Inheritance models "is-a": every Dog is an Animal (not the other way round), so a Dog can be used wherever an Animal is expected.\nThe subclass gets the parent\u2019s attributes and methods without rewriting them. It can add its own, and override (replace) an inherited method with its own version.\n"Has-a", one object holding another as an attribute, is composition: a different relationship.',
    right: '"Dog is an Animal": Dog gets Animal\u2019s attributes and methods, and can add to or override them',
    wrong: [
      '"Dog has an Animal": Dog holds an Animal object as an attribute and passes calls on to it',
      '"Dog is an Animal": Dog gets Animal\u2019s methods but can never change how any of them work',
      '"Animal is a Dog": Animal gets all of Dog\u2019s attributes and methods, and can add to or override them',
    ],
  },
  {
    id: 'oop-polymorphism-dispatch',
    topic: 'oop-basics',
    question: 'What does this print, and what decides which speak() runs each time?',
    code: `class Animal:
    def speak(self):
        return "..."

class Dog(Animal):
    def speak(self):
        return "Woof"

class Cat(Animal):
    def speak(self):
        return "Meow"

for pet in [Dog(), Cat()]:
    print(pet.speak())`,
    answer:
      'Woof, then Meow.\nAt each call Python looks up speak() starting from the actual object\u2019s class. That is dynamic dispatch: the method is chosen at run time by the object\u2019s class, not by how the variable or list was declared.\nThis is polymorphism (one call, behaviour that depends on the class). Each subclass\u2019s speak() overrides Animal\u2019s, so there is no clash, and the lookup is repeated for every call.',
    right: 'Woof, then Meow: the class of each actual object decides which speak() runs',
    wrong: [
      'Two lines of "...": the loop treats every pet as an Animal, so Animal.speak() runs',
      'Woof twice: the method found for the first pet is reused for the rest of the loop',
      'An error: speak() is defined three times, so Python cannot tell which one to call',
    ],
  },
  {
    id: 'oop-overriding-vs-overloading',
    topic: 'oop-basics',
    question: 'Overriding and overloading (a Java term) both reuse a method name. What does each one mean?',
    answer:
      'Overriding: a subclass defines a method with the same name as one it inherits, and its version runs for its objects.\nOverloading (Java): one class has several methods with the same name but different parameter lists, and the compiler picks one from the arguments.\nPython has overriding but no overloading by signature: a second def with the same name simply replaces the first. Default arguments, as in def area(w, h=None), do that job instead.',
    right: 'Overriding: a subclass replaces an inherited method. Overloading: one class, one name, different parameters',
    wrong: [
      'Overriding: one class, one name, different parameters. Overloading: a subclass replaces an inherited method',
      'Overriding: a subclass replaces an inherited method. Overloading: a method calls itself with new parameters',
      'Overriding: a method is hidden from subclasses. Overloading: a class has more methods than its parent',
    ],
  },
  {
    id: 'oop-interface-vs-abstract-class',
    topic: 'oop-basics',
    question: 'In Java terms, what is the difference between an interface and an abstract class?',
    answer:
      'An interface is only a list of methods that a class promises to provide. You cannot create one directly, and it holds no instance state (since Java 8 it may supply default method bodies).\nAn abstract class is a partly built class: it cannot be instantiated either, but it can hold fields and finished methods next to its abstract (body-less) ones.\nA Java class can implement many interfaces but extend only one class.\nPython has neither keyword: write a class that inherits abc.ABC and mark methods @abstractmethod. With no state it acts as an interface, and a Python class may inherit from several.',
    right: 'An interface promises methods but holds no state; an abstract class can also hold state and finished methods',
    wrong: [
      'An abstract class promises methods but holds no state; an interface can also hold state and finished methods',
      'An interface can be instantiated on its own; an abstract class can only be used through a subclass',
      'A class can extend several abstract classes at once but can implement only a single interface',
    ],
  },
  {
    id: 'oop-access-modifiers',
    topic: 'oop-basics',
    question: 'Java marks class members public, protected or private. Who can use each, and what does Python do instead?',
    answer:
      'Public: any code. Protected: the class, its subclasses and (in Java) the rest of its package. Private: the class itself only.\nPython has none of these keywords and enforces no access rules. A leading underscore (_balance) means "internal, leave alone" by convention only.\nA double underscore (__balance) triggers name mangling: Python renames it to _ClassName__balance to avoid clashes in subclasses, but it is still reachable, not truly private.\n"Cannot be changed once set" is a different Java keyword: final.',
    right: 'Public: any code; protected: subclasses and package; private: the class only. Python relies on naming',
    wrong: [
      'Public: any code; protected: the class only; private: subclasses and package. Python relies on naming',
      'Public: any code; protected: subclasses and package; private: the class only. Python has the same keywords',
      'Public: any code; protected: cannot change once set; private: the class only. Python relies on naming',
    ],
  },
  {
    id: 'oop-composition-vs-inheritance',
    topic: 'oop-basics',
    question: 'You are modelling a Car and its Engine. Should Car inherit from Engine, or hold an Engine as an attribute?',
    answer:
      'Hold an Engine as an attribute. A car has an engine: a "has-a" relationship, modelled by composition (one object holding another and calling its methods).\nInheritance is for "is-a", and a car is not a kind of engine, nor is an engine a kind of car.\nInheriting just to reuse start() would hand Car every engine method, wanted or not, and stop you giving a car a different engine, such as an electric motor, later.',
    right: 'Hold an Engine as an attribute: a car has an engine, it is not a kind of engine',
    wrong: [
      'Inherit from Engine: Car then gets start() and stop() for free without writing them',
      'Inherit from Engine: a car is a special kind of engine with wheels and seats added',
      'Make Engine inherit from Car instead, because every engine is built for a car',
    ],
  },
  {
    id: 'oop-class-vs-instance-attribute',
    topic: 'oop-basics',
    question: 'An item is added to basket a only. What does print(b.items) show?',
    code: `class Basket:
    items = []

    def add(self, item):
        self.items.append(item)

a = Basket()
b = Basket()
a.add(1)
print(b.items)`,
    answer:
      '[1].\nitems = [] at class level runs once, when the class is defined, and makes a class attribute: one list shared by every Basket.\nself.items finds that shared list, and append changes it in place, so b sees the item too. Nothing is copied, and reading a class attribute through an instance is allowed.\nPer-object state belongs in __init__: self.items = [] there gives each Basket its own list.',
    right: '[1]: items is a single class attribute, shared by every Basket object',
    wrong: [
      '[]: each Basket object gets its own fresh empty list when it is created',
      '[]: append gives a its own copy of the list before adding the item',
      'An AttributeError: items belongs to the class, so b cannot read it',
    ],
  },
  {
    id: 'oop-super-init',
    topic: 'oop-basics',
    question: 'What happens when the last line of this code runs?',
    code: `class Animal:
    def __init__(self, name):
        self.name = name

class Dog(Animal):
    def __init__(self, name, breed):
        self.breed = breed

    def describe(self):
        return self.name + " the " + self.breed

print(Dog("Rex", "collie").describe())`,
    answer:
      'AttributeError: the Dog object has no attribute name.\nDefining __init__ in Dog overrides Animal.__init__, and Python does not call the parent\u2019s version for you, so self.name = name never runs.\nFix: begin Dog.__init__ with super().__init__(name); super() passes the call on to the parent class.\nThe call Dog("Rex", "collie") matches Dog\u2019s own __init__, so there is no TypeError, and an attribute that was never set raises an error instead of reading as None.',
    right: 'AttributeError: Dog.__init__ never runs Animal.__init__, so self.name is never set',
    wrong: [
      'It prints "Rex the collie": Python runs Animal.__init__ first, automatically',
      'It prints "None the collie": an attribute that was never set reads as None',
      'TypeError: Dog("Rex", "collie") passes two arguments, but Animal.__init__ takes one',
    ],
  },
];

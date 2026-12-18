import type { Card } from '@lp/shared';

export const tfOod: Card[] = [
  {
    id: 'oop-tf-overloading-compile-time',
    topic: 'oop-basics',
    question: 'True or false: Method overloading is resolved at compile time, and method overriding at run time.',
    answer:
      'True. Overloading (one name, different parameter lists) is chosen by the compiler from the argument types.\nOverriding (a subclass replacing an inherited method) is chosen while the program runs, by the object\u2019s actual class.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'oop-tf-abstract-instantiate',
    topic: 'oop-basics',
    question: 'True or false: An abstract class can be instantiated directly.',
    answer:
      'False. An abstract class is declared incomplete, usually with some methods left without a body, so no object can be created from it directly.\nObjects come from a concrete subclass, one that supplies every missing method.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'oop-tf-multiple-interfaces',
    topic: 'oop-basics',
    question: 'True or false: A class can implement more than one interface.',
    answer:
      'True. An interface is a set of methods a class promises to provide, and a class may make several such promises.\nIn Java a class can implement many interfaces but extend (inherit from) only one class.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'oop-tf-private-in-subclass',
    topic: 'oop-basics',
    question: 'True or false: A private field of a parent class can be used directly by code in its subclass.',
    answer:
      'False. A private field (data stored in the object) can be used only by code in the class that declares it; a subclass must go through the parent\u2019s methods.\nProtected is the access level that opens a member to subclasses.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'oop-tf-polymorphism',
    topic: 'oop-basics',
    question: 'True or false: Polymorphism lets the same method call run different code depending on the object\u2019s actual class.',
    answer:
      'True. For example, shape.area() runs the circle formula on a Circle and the square formula on a Square.\nThe caller writes one call; each class supplies its own version by overriding (replacing) the method.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'oop-tf-encapsulation-public',
    topic: 'oop-basics',
    question: 'True or false: Encapsulation means making every field public so any code can change it.',
    answer:
      'False. It is the opposite: an object hides its data and lets it change only through its own methods, which can enforce its rules.\nFor example, withdraw() can refuse to take a balance below zero.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'prin-tf-composition-preferred',
    topic: 'design-principles',
    question: 'True or false: Design guidance usually prefers composition to inheritance for reusing behaviour.',
    answer:
      'True. The usual advice is to favour composition (an object holding parts it calls) over inheritance (extending a parent class).\nHolding a part is looser coupling (less dependence on another class\u2019s insides), and parts can be swapped or mixed at run time.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'prin-tf-high-coupling',
    topic: 'design-principles',
    question: 'True or false: Good design aims for high coupling and low cohesion.',
    answer:
      'False. It is the reverse: low coupling (modules depend little on each other\u2019s details) and high cohesion (each module has one clear job).',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'ptn-tf-singleton',
    topic: 'design-patterns',
    question: 'True or false: The singleton pattern allows only one instance of a class.',
    answer:
      'True. A singleton class has exactly one instance (object), shared through one access point such as Config.instance().\nIts usual cost: it acts as hidden global state, which makes testing harder.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'ptn-tf-observer',
    topic: 'design-patterns',
    question: 'True or false: In the observer pattern, the subject notifies its registered observers when its state changes.',
    answer:
      'True. Observers subscribe to the subject (the object being watched); on each change it calls a method such as update() on every one.\nThe subject knows only that they have that method, not what they do with it.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'ptn-tf-factory',
    topic: 'design-patterns',
    question: 'True or false: A factory lets calling code create objects without naming their concrete class.',
    answer:
      'True. The caller asks the factory for, say, an "sms" notification; the factory picks the concrete class (the exact class to build) and returns it.\nCallers see only the shared parent type, so adding a class does not change them.',
    right: 'True',
    wrong: ['False'],
  },
];

## What the round is

An object-oriented design round asks you to model a small system as classes: a parking lot, a
library, a vending machine. The prompt is short and deliberately vague. Some rounds want only
classes and method names; others want working code for the main path. Ask which at the start.

There is no single right answer. The interviewer judges how you get from a vague prompt to a
clear design: your questions, how you split the work between classes, and how you explain each
choice.

## The six steps

1. **Clarify requirements and scope.** Ask who uses the system, what they do and what is out of
   scope; write the agreed use cases down. Say: "Before I design anything, can I check scope:
   do we handle payment, or only parking and leaving?"
2. **Name the core objects.** Pull them from the use cases (see below) and keep the few that
   matter. Say: "The main objects I see are the lot, its levels, spots, vehicles and tickets."
3. **Decide relationships.** For each pair: has-a (one object holds another: composition) or
   is-a (a subclass: inheritance), and how many of each. Say: "A level has many spots, so that's
   composition; I see no is-a yet, because vehicles differ only by size."
4. **Give each class its main methods.** Write signatures with inputs and outputs, and say which
   class owns each and why. Say: "The lot owns enter and leave because it holds the tickets."
5. **Walk one use case through the design.** Trace which object calls which for one scenario;
   gaps show up fast. Say: "Let me check this by walking one car in and out."
6. **Discuss extensions.** Show that a new requirement needs only a small change, and raise
   concurrency if it applies. Say: "For electric-vehicle spots I'd add a kind to the spot and
   check it in fits; nothing else changes."

## A time plan for 45 minutes

- **0 to 5:** clarify scope and write the use cases down.
- **5 to 12:** core objects and their relationships.
- **12 to 20:** main methods, as signatures.
- **20 to 35:** code the main path if code is wanted; otherwise go deeper on the hardest part.
- **35 to 40:** walk one use case through and fix what it exposes.
- **40 to 45:** extensions, and your own questions.

Check in at the end of each step: interviewers often steer you towards what they want to see.

## How to find the classes

Write the use cases as plain sentences, then read them for two kinds of word:

- **Nouns are candidate classes.** "A vehicle enters the lot, takes a ticket and parks in a spot"
  gives vehicle, lot, ticket and spot.
- **Verbs are candidate methods.** Enter, take, park, pay, leave.

Then prune, because the first list is always too long:

- **A noun that is only a value becomes a field:** a plate number is a string on `Vehicle`.
- **Synonyms merge:** "car" and "vehicle" are one class unless they behave differently.
- **Out-of-scope nouns go:** the driver's home address.
- **A noun stays a class if it has state and behaviour, or a lifecycle:** a ticket is issued,
  paid and closed.

## Where behaviour goes

**Put a method with the data it needs.** `fits` belongs on the spot, because the spot knows its
size and whether it is free; finding a free spot belongs on whatever holds all the spots. This is
often called the information expert rule, and it keeps each change in one place.

**Composition before inheritance.** A subclass depends on its parent's internals, so changing the
parent can break every child. Composition lets you swap a part: a lot holding a fee rule object
can change pricing without a `WeekendParkingLot` subclass.

**An enum for a label, subclasses for different behaviour.** An enum is a fixed set of named
values. If types differ only in data, such as vehicle sizes, an enum field is enough. If they do
different work, such as paying by card or in cash, each gets a class behind one shared interface.
Java has `interface` and `abstract class`; Python uses `abc.ABC` with `@abstractmethod`, which
refuses to make an object of any class that leaves the method out.

```python
from abc import ABC, abstractmethod
from enum import Enum


class Size(Enum):
    """A label: vehicles differ only in this, so it is a field, not a subclass."""
    SMALL = 1
    MEDIUM = 2
    LARGE = 3


class Payment(ABC):
    """The shared interface: every way of paying must offer pay()."""

    @abstractmethod
    def pay(self, cents: int) -> str: ...


class CardPayment(Payment):
    """Different behaviour: charges a card."""

    def pay(self, cents: int) -> str:
        return f"charged {cents} cents to the card"


class CashPayment(Payment):
    """Different behaviour: takes cash and works out the change."""

    def __init__(self, handed_over: int) -> None:
        self.handed_over = handed_over

    def pay(self, cents: int) -> str:
        return f"took {cents} cents in cash, change {self.handed_over - cents}"


if __name__ == "__main__":
    payments: list[Payment] = [CardPayment(), CashPayment(handed_over=1000)]
    results = [payment.pay(600) for payment in payments]  # the caller never asks which
    assert results[0] == "charged 600 cents to the card"
    assert results[1] == "took 600 cents in cash, change 400"
    assert Size.SMALL.value < Size.LARGE.value
    print(results)
```

## What interviewers listen for

- **Questions before design**, and assumptions said out loud.
- **Clear responsibilities.** Each class has one job you can state in a sentence.
- **Encapsulation.** Other classes change an object's state through its methods, not by editing
  its fields. Java marks such fields `private`; Python's convention is a leading underscore, as
  in `_spots`.
- **A reason for each choice.** "I chose composition because..." counts more than the choice.
- **Room to grow.** A new requirement means a new class or field, not a rewrite.
- **Working code** for the main path, when code is asked for.

## Common mistakes

- Drawing classes before agreeing scope, then building features nobody asked for.
- One "god class" that holds all the state and does all the work; or a class for every noun.
- A subclass per type that differs only in a label, such as `Car` and `Van`.
- Public fields edited from anywhere, so no class is in charge of its own state.
- Going silent: the interviewer can only credit reasoning they hear.

## The task

"A shelter takes in dogs and cats. Someone adopting can ask for the animal that has waited longest
of all, or for the dog that has waited longest, or for the cat that has waited longest. Design the
classes, and make every operation O(1)."

What it really tests: object-oriented modelling (what belongs in which class, and when inheritance
earns its place) plus a structure that makes every request cheap.

## Questions to ask first

1. Only dogs and cats? Yes for now; a third species is a follow-up.
2. What if there is no animal of the kind asked for? Return `None` (the reason is in Follow-ups).
3. Is "waited longest" about arrival order or clock time? Arrival order: whoever came in first.
4. Can someone ask for a particular animal by name? Not in the base version.

## The idea

The obvious design keeps one list of all animals in arrival order. "Oldest overall" is the front,
which is cheap. "Oldest dog" is not: you walk past every cat until you meet a dog, O(n) for n
animals, and removing it from the middle of a list shifts every later element, also O(n).

Instead, keep one **queue** (first in, first out) per species: a `deque` of dogs and a `deque` of
cats. A new animal joins the back of its own queue, so each queue stays in arrival order, and the
oldest dog is simply the front of the dog queue: O(1).

Splitting loses the order between species. To get it back, the shelter keeps one **arrival
counter**, a number that goes up by one for every animal taken in, whatever its species, and stamps
it on the animal. The oldest animal overall is then the front of whichever queue has the smaller
stamp: one comparison, O(1).

Why a counter and not the time of day? Two animals can arrive within the same clock tick and tie,
and a wall clock can even be set backwards. A counter never ties and never goes back.

## The classes

- `Animal` is the **base class**: it holds what every animal has, a name and an arrival number. It
  is abstract, meaning you cannot create a plain `Animal`, only a dog or a cat. Java calls this an
  **abstract class** (or an **interface** when it has methods but no fields); Python writes it as
  a class that inherits from `abc.ABC` and marks at least one method with `@abstractmethod`.
- `Dog` and `Cat` are **subclasses**: they inherit the name and the arrival number, and each
  supplies its own `care_note`. That different behaviour is what justifies them (see Follow-ups).
- `Shelter` owns the two queues and the counter. The counter belongs here, not on `Animal`: the
  arrival order is a fact about this shelter's intake, and an animal cannot know how many others
  came before it. A counter kept as a class attribute on `Animal` (a `static` field in Java) would
  be shared by every shelter in the program, so two shelters, or two tests, would mix their
  numbers.

## Code

```python
from abc import ABC, abstractmethod
from collections import deque


class Animal(ABC):
    """Something the shelter holds: a name and an arrival number."""

    def __init__(self, name: str) -> None:
        self.name = name
        self.arrival = -1  # stamped by Shelter.take_in

    @abstractmethod
    def care_note(self) -> str:
        """What this animal needs each day."""


class Dog(Animal):
    """A dog; it differs from a cat in the care it needs."""

    def care_note(self) -> str:
        return "needs a walk twice a day"


class Cat(Animal):
    """A cat; it differs from a dog in the care it needs."""

    def care_note(self) -> str:
        return "needs a clean litter tray"


class Shelter:
    """Holds dogs and cats, and gives out the longest-waiting first."""

    def __init__(self) -> None:
        self._dogs: deque[Dog] = deque()
        self._cats: deque[Cat] = deque()
        self._next_arrival = 0

    def take_in(self, animal: Animal) -> None:
        if isinstance(animal, Dog):
            queue = self._dogs
        elif isinstance(animal, Cat):
            queue = self._cats
        else:
            raise TypeError("this shelter takes only dogs and cats")
        animal.arrival = self._next_arrival
        self._next_arrival += 1
        queue.append(animal)

    def adopt_dog(self) -> Dog | None:
        return self._dogs.popleft() if self._dogs else None

    def adopt_cat(self) -> Cat | None:
        return self._cats.popleft() if self._cats else None

    def adopt_any(self) -> Animal | None:
        if not self._dogs:
            return self.adopt_cat()
        if not self._cats:
            return self.adopt_dog()
        if self._dogs[0].arrival < self._cats[0].arrival:
            return self.adopt_dog()
        return self.adopt_cat()


if __name__ == "__main__":
    shelter = Shelter()
    for animal in [Dog("Rex"), Cat("Tom"), Cat("Mia"), Dog("Bo")]:
        shelter.take_in(animal)
    adopted = [
        shelter.adopt_cat(),  # Tom: the oldest cat
        shelter.adopt_any(),  # Rex: arrival 0 beats Mia's 2
        shelter.adopt_dog(),  # Bo: the only dog left
        shelter.adopt_dog(),  # None: no dogs left
        shelter.adopt_any(),  # Mia: the only animal left
        shelter.adopt_any(),  # None: the shelter is empty
    ]
    names = [a.name if a else None for a in adopted]
    assert names == ["Tom", "Rex", "Bo", None, "Mia", None]
    assert adopted[4].care_note() == "needs a clean litter tray"
    print("adopted in order:", names)
```

## Walk-through

The number after each name is its arrival stamp.

```text
take_in Rex   stamp 0   dogs [Rex0]         cats []
take_in Tom   stamp 1   dogs [Rex0]         cats [Tom1]
take_in Mia   stamp 2   dogs [Rex0]         cats [Tom1, Mia2]
take_in Bo    stamp 3   dogs [Rex0, Bo3]    cats [Tom1, Mia2]
adopt_cat -> Tom        dogs [Rex0, Bo3]    cats [Mia2]
adopt_any -> Rex        fronts Rex0 and Mia2: 0 < 2, so the dog
                        dogs [Bo3]          cats [Mia2]
adopt_dog -> Bo         dogs []             cats [Mia2]
adopt_dog -> None       no dogs
adopt_any -> Mia        dog queue empty: take the front cat
adopt_any -> None       shelter empty
```

The demo prints `adopted in order: ['Tom', 'Rex', 'Bo', None, 'Mia', None]`.

## Cost

- `take_in`: O(1). A type check, a counter increment and a deque append.
- `adopt_dog`, `adopt_cat`: O(1). One `popleft` from the front of a deque.
- `adopt_any`: O(1). Look at two fronts, compare two numbers, one `popleft`.
- Space: O(n) for n animals in the shelter.

## Follow-ups

- **Add a third species without editing every method.** Replace the two named queues with a
  dictionary from species (the class itself, such as `Dog`) to its queue. `take_in` appends to
  `queues[type(animal)]`, one `adopt(species)` replaces `adopt_dog` and `adopt_cat`, and
  `adopt_any` takes the smallest stamp among the non-empty fronts: O(k) for k species, which stays
  constant while k is small.
- **Why `None` for an empty shelter, not an exception?** Having no animal to give is a normal state
  for a shelter, not a programming error, so the caller checks `if animal is None`. An exception
  (such as `LookupError`) fits better when an empty result means the caller made a mistake. Either
  can be right; say which you chose and why.
- **Adopt a particular animal by name.** That is a removal from the middle of a queue, O(n) in a
  deque. For O(1), map each animal's ID (names repeat) to a node in a doubly linked list per
  species, as in an LRU cache; or mark it adopted and skip marked animals when they reach the front.
- **Do you need subclasses at all?** Only because `Dog` and `Cat` behave differently here
  (`care_note`). If species were just a label, one `Animal` class with a `species` field holding an
  `Enum` value would be simpler, and a new species would be one new enum member.

## Common mistakes

- One mixed list, scanned for the first dog: O(n).
- A separate counter per species, so a dog's stamp and a cat's stamp can no longer be compared.
- Stamping animals with the clock time, which can tie.
- Reading `self._dogs[0]` without checking that the queue is not empty, which raises `IndexError`.
- Using a Python list with `pop(0)` as the queue, which is O(n).

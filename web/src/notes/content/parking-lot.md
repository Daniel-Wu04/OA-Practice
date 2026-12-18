## The task

"Design a parking lot with several levels and spots in three sizes. A vehicle drives in, takes a
ticket, parks, pays on the way out and leaves. Give me the classes and the code for entering and
leaving."

What it is really testing: splitting a familiar process into classes with clear jobs, with each
piece of behaviour next to the data it needs.

## Questions to ask first

1. **Can a vehicle use a bigger spot?** Assume yes: its own size or larger, never smaller.
2. **How is the fee worked out?** Assume a price per started hour, set by the size of the spot
   used, since that is the room taken. A 61-minute stay pays two hours; a short stay pays one.
3. **How does a driver prove when they came in?** A ticket. The lot keeps open tickets by number
   plate, since a plate can only be inside once.
4. **What happens when the lot is full?** `enter` returns no ticket (`None`).
5. **One entrance or several?** One for the code; several is a follow-up.

## The idea

The obvious slow approach is one flat list of every spot: parking scans it for a free spot, and
leaving scans it again for the plate. Both cost O(S), where S is the number of spots (big-O
notation: the work grows in step with the lot).

Two data structures fix the worst of it:

- **Spots per level, sorted smallest first.** It mirrors the building, and the first spot that
  fits is the tightest, which keeps large spots for large vehicles.
- **A dictionary of open tickets, keyed by plate.** A dictionary (a hash map) finds a key in
  constant time on average, so leaving is O(1).

Finding a spot still scans here: a fair first answer, with the faster version as a follow-up.
Sizes are an **enum**, a fixed set of named values; numbering them 1 to 3 lets code compare them.

## The classes

- **`Size`**: vehicles and spots differ only by this label, not by behaviour, so a field is
  enough; no subclasses.
- **`Vehicle`** holds a plate and a size, nothing else.
- **`ParkingSpot`** owns its size and its vehicle. `fits` lives here because the spot holds both
  facts it needs: whether it is free and how big it is. `park` and `free` change the spot through
  its own methods, so no other class edits its fields.
- **`Level`** owns its spots and `find_spot`, the search over them.
- **`ParkingLot`** owns the levels, open tickets and fee rule, and offers `enter` and `leave`.
  The lot, not the vehicle, finds the spot, because only the lot holds the spots. Putting a
  method with the data it needs is called the information expert rule.
- **`Ticket`** records one visit. The entry time lives here, not on the vehicle, because a
  vehicle comes back many times.
- **`HourlyRate`** is the fee rule, handed to the lot. Java would declare a `RateRule` interface;
  in Python any object with a matching `fee` method works (`typing.Protocol` can name that
  shape). Holding the rule as a part (composition) makes new pricing a new object, not a change
  to the lot.

`@dataclass` writes `__init__` for field-holding classes. A leading underscore (`_open_tickets`)
is Python's convention for Java's `private`. Money is whole cents in an `int`: a float cannot hold
most decimal amounts exactly.

## Code

```python
import math
from dataclasses import dataclass
from datetime import datetime
from enum import Enum


class Size(Enum):
    """How much room a vehicle needs or a spot offers, smallest first."""
    SMALL = 1
    MEDIUM = 2
    LARGE = 3


@dataclass
class Vehicle:
    """A vehicle: its number plate and the room it needs."""
    plate: str
    size: Size


@dataclass
class ParkingSpot:
    """One spot of a fixed size that holds at most one vehicle."""
    spot_id: str
    size: Size
    vehicle: Vehicle | None = None

    def fits(self, vehicle: Vehicle) -> bool:
        return self.vehicle is None and vehicle.size.value <= self.size.value

    def park(self, vehicle: Vehicle) -> None:
        self.vehicle = vehicle

    def free(self) -> None:
        self.vehicle = None


class Level:
    """One floor of the lot, with its spots kept smallest first."""

    def __init__(self, spots: list[ParkingSpot]) -> None:
        self._spots = sorted(spots, key=lambda spot: spot.size.value)

    def find_spot(self, vehicle: Vehicle) -> ParkingSpot | None:
        for spot in self._spots:  # smallest first, so the first fit is the tightest
            if spot.fits(vehicle):
                return spot
        return None


@dataclass
class Ticket:
    """One visit: which vehicle, which spot, and when it came in."""
    vehicle: Vehicle
    spot: ParkingSpot
    entered: datetime


@dataclass
class HourlyRate:
    """Fee rule: a price in cents for each started hour, set by the spot's size."""
    cents_per_hour: dict[Size, int]

    def fee(self, ticket: Ticket, left: datetime) -> int:
        seconds = (left - ticket.entered).total_seconds()
        hours = max(1, math.ceil(seconds / 3600))  # a started hour counts in full
        return hours * self.cents_per_hour[ticket.spot.size]


class ParkingLot:
    """The whole lot: finds a spot, issues the ticket, charges on the way out."""

    def __init__(self, levels: list[Level], rate: HourlyRate) -> None:
        self._levels = levels
        self._rate = rate
        self._open_tickets: dict[str, Ticket] = {}  # plate -> ticket

    def enter(self, vehicle: Vehicle, now: datetime) -> Ticket | None:
        if vehicle.plate in self._open_tickets:
            raise ValueError(f"{vehicle.plate} is already inside")
        for level in self._levels:
            spot = level.find_spot(vehicle)
            if spot is not None:
                spot.park(vehicle)
                ticket = Ticket(vehicle, spot, now)
                self._open_tickets[vehicle.plate] = ticket
                return ticket
        return None  # no free spot of this size or larger

    def leave(self, plate: str, now: datetime) -> int:
        ticket = self._open_tickets.pop(plate)
        ticket.spot.free()
        return self._rate.fee(ticket, now)


if __name__ == "__main__":
    def at(hour: int, minute: int) -> datetime:
        return datetime(2026, 1, 5, hour, minute)

    level = Level([ParkingSpot("L1", Size.LARGE), ParkingSpot("S1", Size.SMALL),
                   ParkingSpot("M1", Size.MEDIUM)])
    rate = HourlyRate({Size.SMALL: 200, Size.MEDIUM: 300, Size.LARGE: 500})
    lot = ParkingLot([level], rate)
    van = Vehicle("VAN1", Size.LARGE)
    assert lot.enter(Vehicle("BIKE1", Size.SMALL), at(9, 0)).spot.spot_id == "S1"
    assert lot.enter(Vehicle("CAR1", Size.MEDIUM), at(9, 10)).spot.spot_id == "M1"
    assert lot.enter(Vehicle("CAR2", Size.MEDIUM), at(9, 20)).spot.spot_id == "L1"
    assert lot.enter(van, at(9, 30)) is None
    fees = [lot.leave("BIKE1", at(9, 40)), lot.leave("CAR1", at(11, 5)),
            lot.leave("CAR2", at(11, 20))]
    assert fees == [200, 600, 1000]
    assert lot.enter(van, at(11, 25)).spot.spot_id == "L1"
    print("fees in cents:", fees, "- VAN1 parked in L1 on its second try")
```

## Walk-through

One level with spots given as L1 (large), S1 (small), M1 (medium); `Level` sorts them to S1, M1,
L1. Prices per started hour: small 200 cents, medium 300, large 500.

```text
09:00  BIKE1 (small) enters    S1 is free and fits          -> ticket for S1
09:10  CAR1 (medium) enters    S1 taken; M1 fits            -> ticket for M1
09:20  CAR2 (medium) enters    S1 and M1 taken; L1 fits     -> ticket for L1
09:30  VAN1 (large) enters     only L1 is large; taken      -> None, barrier stays down
09:40  BIKE1 leaves            40 min = 1 started hour      -> 1 x 200 = 200 cents
11:05  CAR1 leaves             1 h 55 min = 2 hours         -> 2 x 300 = 600 cents
11:20  CAR2 leaves             exactly 2 hours = 2 hours    -> 2 x 500 = 1000 cents
11:25  VAN1 enters again       L1 was freed at 11:20        -> ticket for L1
```

CAR2 pays the large rate because it used a large spot, as agreed in the questions.

## Cost

S is the number of spots in the lot, L the number on one level.

- `fits`, `park`, `free`: O(1), a few field reads or writes.
- `find_spot`: O(L), a scan of one level.
- `enter`: O(S) at worst, scanning every level; storing the ticket is O(1) on average.
- `leave`: O(1) on average: one dictionary removal and some arithmetic.
- Building a level: O(L log L) once, for the sort.
- Space: O(S): the spots, and at most one ticket per spot.

## Follow-ups

- **Make finding a spot O(1).** Keep a list of free spots per size: `enter` takes one from the
  smallest size that has any (three lists at most); `leave` puts it back.
- **Several entrances at once.** Two gates could take the same spot, a race condition. Lock
  "find a spot and mark it taken" so it runs as one step: Java's `synchronized` or a mutex (a
  lock one thread holds at a time), Python's `threading.Lock`.
- **Reserved or electric-vehicle spots.** Give the spot a kind (an enum: REGULAR, RESERVED,
  CHARGING) and check it in `fits`.
- **A lost ticket.** Tickets are kept by plate, so staff find the entry time from the plate; a
  fixed lost-ticket fee belongs in the rate rule.

## Common mistakes

- Putting the entry time on `Vehicle`, which breaks on its second visit.
- A subclass per vehicle type (`Car`, `Van`) that differs only in size.
- Forgetting to free the spot on the way out.
- Reading the real clock inside the classes, which makes fees untestable: pass `now` in.
- Storing money as a float.

"""Select the main Senne by exact OSM names, not similarly named tributaries."""
import math

NAMES = {'zenne', 'senne', 'la senne', 'senne - zenne', 'zenne - senne'}
MAX_GAP_M = 600


def estimate_gaps(lines):
    """Straight illustrative links, never surveyed river geometry.

    Only join free ends within 600 m whose outward directions face the gap
    within 45 degrees. Shortest first, at most one join per end, no cycles.
    """
    paths = [[tuple(line[i:i + 2]) for i in range(0, len(line), 2)] for line in lines]
    parent = list(range(len(paths)))

    def root(i):
        while parent[i] != i:
            i = parent[i]
        return i

    def distance_to_segment(p, a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))) if dx or dy else 0
        return math.dist(p, (a[0] + t * dx, a[1] + t * dy))

    ends = []
    for i, path in enumerate(paths):
        if len(path) < 2 or math.dist(path[0], path[-1]) <= 2:
            continue
        for points in (path, list(reversed(path))):
            p = points[0]
            touching = False
            for j, other in enumerate(paths):
                if i != j and any(distance_to_segment(p, a, b) <= 2 for a, b in zip(other, other[1:])):
                    parent[root(i)] = root(j)
                    touching = True
            if touching:
                continue
            # Use a short stretch of mapped direction, not a nearly coincident vertex.
            q = next((q for q in points[1:] if math.dist(p, q) >= 20), points[-1])
            length = math.dist(p, q)
            if length:
                ends.append((i, p, ((p[0] - q[0]) / length, (p[1] - q[1]) / length)))

    candidates = []
    for a, (i, p, direction) in enumerate(ends):
        for b in range(a + 1, len(ends)):
            j, q, back = ends[b]
            length = math.dist(p, q)
            if root(i) == root(j) or not 2 < length <= MAX_GAP_M:
                continue
            dx, dy = (q[0] - p[0]) / length, (q[1] - p[1]) / length
            if direction[0] * dx + direction[1] * dy >= math.sqrt(0.5) and -back[0] * dx - back[1] * dy >= math.sqrt(0.5):
                candidates.append((length, a, b))
    used, result = set(), []
    for _, a, b in sorted(candidates):
        i, p, _ = ends[a]
        j, q, _ = ends[b]
        if a in used or b in used or root(i) == root(j):
            continue
        used.update((a, b))
        parent[root(i)] = root(j)
        result.append([*p, *q])
    return result


def is_senne(tags):
    # Prefer the primary name: an old branch can also have name:fr=Senne.
    name = tags.get('name', '').strip().casefold()
    return name in NAMES if name else any(tags.get(k, '').strip().casefold() in NAMES for k in ('name:nl', 'name:fr'))


if __name__ == '__main__':
    assert is_senne({'name': 'Senne - Zenne'})
    assert is_senne({'name:fr': 'La Senne'})
    for name in ('Sennette', 'Oude Zenne', 'Ruisseau de Senne', 'Kleine Zenne'):
        assert not is_senne({'name': name, 'name:fr': 'Senne'})
    assert not is_senne({})
    print('Senne name selection passed')

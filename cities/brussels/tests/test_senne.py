"""Run with python cities/brussels/tests/test_senne.py."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'bake'))
from senne import estimate_gaps


class SenneGaps(unittest.TestCase):
    def test_short_aligned_gap(self):
        self.assertEqual(estimate_gaps([[0, 0, 100, 0], [300, 0, 400, 0]]), [[100, 0, 300, 0]])

    def test_no_guess_for_large_gap_or_parallel_reaches(self):
        self.assertEqual(estimate_gaps([[0, 0, 100, 0], [701, 0, 800, 0]]), [])
        self.assertEqual(estimate_gaps([[0, 0, 100, 0], [0, 50, 100, 50]]), [])

    def test_connected_segments_and_closed_loop_need_no_guess(self):
        self.assertEqual(estimate_gaps([[0, 0, 100, 0], [100, 0, 200, 0]]), [])
        self.assertEqual(estimate_gaps([[0, 0, 100, 0, 100, 100, 0, 100, 0, 0]]), [])

    def test_endpoint_touching_another_line_is_not_a_gap(self):
        self.assertEqual(estimate_gaps([[0, 0, 100, 0], [100, -100, 100, 100], [200, 0, 300, 0]]), [])

    def test_only_one_connection_per_endpoint(self):
        lines = [[0, 0, 100, 0], [300, 0, 400, 0], [310, 10, 410, 10]]
        self.assertEqual(estimate_gaps(lines), [[100, 0, 300, 0]])
        self.assertEqual(lines[0], [0, 0, 100, 0])

    def test_empty_and_degenerate_lines(self):
        self.assertEqual(estimate_gaps([]), [])
        self.assertEqual(estimate_gaps([[0, 0, 0, 0]]), [])


if __name__ == '__main__':
    unittest.main()

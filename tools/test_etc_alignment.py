import unittest
import numpy as np
from etc_alignment import align_meas_to_direct


class DirectArrivalTest(unittest.TestCase):
    def test_stronger_reflection_preserves_relative_delay(self):
        ir = np.zeros(1500)
        ir[[0, 527, 1034]] = [0.01, -0.8, -1.0]
        aligned = align_meas_to_direct(ir, 44100, 4 / 341.81)
        self.assertEqual(np.flatnonzero(aligned).tolist(), [516, 1023])
        self.assertEqual(aligned[516], -0.8)
        self.assertEqual(aligned[1023], -1.0)

    def test_early_peak_and_record_end(self):
        ir = np.array([1., 0., 0., 2.])
        np.testing.assert_array_equal(align_meas_to_direct(ir, 1000, .001), [0, 1, 0, 0])

    def test_missing_direct_is_not_replaced_by_echo(self):
        with self.assertRaises(ValueError):
            align_meas_to_direct(np.array([0., 0., 0., 1.]), 1000, .001)

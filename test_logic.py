import unittest
import os
import json
import lunch_app

# Use a test file
TEST_FILE = "test_options.json"
lunch_app.DATA_FILE = TEST_FILE

class TestLunchManager(unittest.TestCase):
    def setUp(self):
        # Clean up before test
        if os.path.exists(TEST_FILE):
            os.remove(TEST_FILE)
        self.manager = lunch_app.LunchManager()

    def tearDown(self):
        # Clean up after test
        if os.path.exists(TEST_FILE):
            os.remove(TEST_FILE)

    def test_add_option_probability(self):
        # 1. Add A -> 100%
        self.manager.add_option("A")
        self.assertEqual(len(self.manager.options), 1)
        self.assertAlmostEqual(self.manager.options[0].probability, 1.0)

        # 2. Add B -> A=50%, B=50%
        self.manager.add_option("B")
        self.assertEqual(len(self.manager.options), 2)
        self.assertAlmostEqual(self.manager.options[0].probability, 0.5)
        self.assertAlmostEqual(self.manager.options[1].probability, 0.5)

    def test_lock_probability(self):
        self.manager.add_option("A")
        self.manager.add_option("B") # Both 0.5

        # 3. Lock A -> A=0.5, B=0.5
        opt_a = self.manager.options[0]
        self.manager.toggle_lock_by_name(opt_a.name, True)
        self.assertTrue(opt_a.locked)
        self.assertAlmostEqual(opt_a.probability, 0.5)
        self.assertAlmostEqual(self.manager.options[1].probability, 0.5)

        # 4. Add C -> A=0.5 (Locked), B=0.25, C=0.25
        self.manager.add_option("C")
        self.assertEqual(len(self.manager.options), 3)
        # Verify A is still 0.5
        self.assertAlmostEqual(self.manager.options[0].probability, 0.5)
        # Verify B and C split the remaining 0.5
        self.assertAlmostEqual(self.manager.options[1].probability, 0.25)
        self.assertAlmostEqual(self.manager.options[2].probability, 0.25)

    def test_delete_probability(self):
        self.manager.add_option("A")
        self.manager.add_option("B")
        self.manager.add_option("C")
        # All 0.333...

        # Lock A at 0.333
        opt_a = self.manager.options[0]
        self.manager.toggle_lock_by_name(opt_a.name, True)
        
        # Delete B
        opt_b = self.manager.options[1]
        self.manager.remove_option_by_name(opt_b.name)
        
        # Remaining: A(Locked 0.333), C(Unlocked)
        # C should get remaining 0.666
        opt_c = self.manager.options[1] # C is now at index 1
        self.assertAlmostEqual(opt_a.probability, 1.0/3.0)
        self.assertAlmostEqual(opt_c.probability, 2.0/3.0)

    def test_persistence(self):
        self.manager.add_option("A")
        self.manager.add_option("B")
        
        # New manager instance should load same data
        new_manager = lunch_app.LunchManager()
        self.assertEqual(len(new_manager.options), 2)
        self.assertEqual(new_manager.options[0].name, "A")
        self.assertEqual(new_manager.options[1].name, "B")

    def test_remaining_locked_options_are_normalized(self):
        self.manager.add_option("A")
        self.manager.add_option("B")
        self.manager.add_option("C")

        self.manager.toggle_lock_by_name("A", True)
        self.manager.toggle_lock_by_name("B", True)
        self.manager.remove_option_by_name("C")

        self.assertEqual(len(self.manager.options), 2)
        self.assertAlmostEqual(self.manager.options[0].probability, 0.5)
        self.assertAlmostEqual(self.manager.options[1].probability, 0.5)
        self.assertAlmostEqual(
            sum(o.probability for o in self.manager.options), 1.0
        )

    def test_single_locked_option_is_always_selected(self):
        self.manager.add_option("A")
        self.manager.add_option("B")

        self.manager.toggle_lock_by_name("A", True)
        self.manager.remove_option_by_name("B")

        self.assertEqual(len(self.manager.options), 1)
        self.assertAlmostEqual(self.manager.options[0].probability, 1.0)
        self.assertEqual(self.manager.get_random_choice(), (True, "A"))

    def test_groups_split_and_toggle(self):
        self.manager.add_option("A", "饭")
        self.manager.add_option("B", "饭")
        self.manager.add_option("C", "面")

        # 三选一，各 1/3
        self.assertAlmostEqual(self.manager.options[2].probability, 1.0 / 3.0)

        # 关掉「面」：里面归零，其余两组平分
        ok, _ = self.manager.toggle_group("面", False)
        self.assertTrue(ok)
        self.assertAlmostEqual(self.manager.options[0].probability, 0.5)
        self.assertAlmostEqual(self.manager.options[1].probability, 0.5)
        self.assertEqual(self.manager.options[2].probability, 0.0)
        self.assertAlmostEqual(
            sum(o.probability for o in self.manager.options), 1.0
        )

        # 重新开启：回到三选一
        self.manager.toggle_group("面", True)
        self.assertAlmostEqual(self.manager.options[2].probability, 1.0 / 3.0)
        self.assertAlmostEqual(
            sum(o.probability for o in self.manager.options), 1.0
        )

    def test_locked_option_survives_group_toggle(self):
        self.manager.add_option("A", "饭")
        self.manager.add_option("B", "饭")
        self.manager.add_option("C", "面")

        self.manager.toggle_lock_by_name("A", True)
        pinned = self.manager.options[0].probability

        self.manager.toggle_group("饭", False)
        self.assertEqual(self.manager.options[0].probability, 0.0)
        self.assertAlmostEqual(self.manager.options[2].probability, 1.0)

        self.manager.toggle_group("饭", True)
        self.assertAlmostEqual(self.manager.options[0].probability, pinned)
        # B 与 C 都是未锁定项，平分剩下的概率
        self.assertAlmostEqual(self.manager.options[1].probability, (1.0 - pinned) / 2)
        self.assertAlmostEqual(
            sum(o.probability for o in self.manager.options), 1.0
        )

    def test_set_probability_redistributes(self):
        for name in ("A", "B", "C"):
            self.manager.add_option(name)

        ok, _ = self.manager.set_probability("A", 0.5)
        self.assertTrue(ok)
        probs = {o.name: o.probability for o in self.manager.options}
        self.assertAlmostEqual(probs["A"], 0.5)
        self.assertAlmostEqual(probs["B"], 0.25)
        self.assertAlmostEqual(probs["C"], 0.25)
        self.assertFalse(self.manager.options[0].locked)  # 改概率不会自动锁定

        # 第二个也只能在剩余空间里设定
        ok, _ = self.manager.set_probability("B", 0.3)
        self.assertTrue(ok)
        probs = {o.name: o.probability for o in self.manager.options}
        self.assertAlmostEqual(probs["C"], 0.2)
        self.assertAlmostEqual(sum(probs.values()), 1.0)

        # 超出剩余空间要拒绝，且不改动原状态
        ok, msg = self.manager.set_probability("C", 0.5)
        self.assertFalse(ok)
        self.assertAlmostEqual(
            {o.name: o.probability for o in self.manager.options}["B"], 0.3
        )

        # 越界值也要拒绝
        self.assertFalse(self.manager.set_probability("A", 1.4)[0])
        self.assertFalse(self.manager.set_probability("A", -0.1)[0])

    def test_toggle_lock_keeps_probability(self):
        for name in ("A", "B", "C"):
            self.manager.add_option(name)

        before = {o.name: o.probability for o in self.manager.options}
        ok, msg = self.manager.toggle_lock_by_name("A", True)
        self.assertTrue(ok)
        self.assertIn("保持不变", msg)
        after = {o.name: o.probability for o in self.manager.options}
        for name in before:
            self.assertAlmostEqual(before[name], after[name])

        # 解锁同样不改数值
        ok, msg = self.manager.toggle_lock_by_name("A", False)
        self.assertTrue(ok)
        self.assertIn("保持不变", msg)
        after2 = {o.name: o.probability for o in self.manager.options}
        for name in before:
            self.assertAlmostEqual(before[name], after2[name])

    def test_unlocked_options_average_after_change(self):
        for name in ("A", "B", "C"):
            self.manager.add_option(name)

        # 手动改 A，但不锁定：A 保持，B/C 平分剩余
        self.manager.set_probability("A", 0.6)
        probs = {o.name: o.probability for o in self.manager.options}
        self.assertAlmostEqual(probs["A"], 0.6)
        self.assertAlmostEqual(probs["B"], 0.2)

        # 新增 D：未锁定的项回到平均分配
        self.manager.add_option("D")
        probs = {o.name: o.probability for o in self.manager.options}
        for name in ("A", "B", "C", "D"):
            self.assertAlmostEqual(probs[name], 0.25)

        # 锁定 A 后新增 E：A 不变，其余平分
        self.manager.toggle_lock_by_name("A", True)
        self.manager.add_option("E")
        probs = {o.name: o.probability for o in self.manager.options}
        self.assertAlmostEqual(probs["A"], 0.25)
        for name in ("B", "C", "D", "E"):
            self.assertAlmostEqual(probs[name], 0.75 / 4)

    def test_set_probability_rejects_closed_group(self):
        self.manager.add_option("A", "饭")
        self.manager.add_option("B", "面")
        self.manager.toggle_group("饭", False)
        ok, msg = self.manager.set_probability("A", 0.5)
        self.assertFalse(ok)
        self.assertIn("组已关闭", msg)


        import json as _json

        with open(TEST_FILE, "w", encoding="utf-8") as fh:
            _json.dump([{"name": "旧A", "locked": False, "probability": 0.5},
                        {"name": "旧B", "locked": False, "probability": 0.5}], fh)

        manager = lunch_app.LunchManager()
        self.assertEqual(len(manager.options), 2)
        self.assertEqual(manager.options[0].group, lunch_app.UNGROUPED)
        self.assertEqual([g["name"] for g in manager.get_groups()], [lunch_app.UNGROUPED])

    def test_rename_option_keeps_probability_and_group(self):
        self.manager.add_option("A", "饭")
        self.manager.add_option("B", "饭")
        before = {o.name: o.probability for o in self.manager.options}

        ok, msg = self.manager.rename_option("A", "黄焖鸡")
        self.assertTrue(ok, msg)
        self.assertEqual(self.manager.options[0].name, "黄焖鸡")
        self.assertEqual(self.manager.options[0].group, "饭")
        self.assertAlmostEqual(self.manager.options[0].probability, before["A"])

        # 改名后仍然可以按新名字操作
        ok, msg = self.manager.remove_option_by_name("黄焖鸡")
        self.assertTrue(ok, msg)
        self.assertEqual([o.name for o in self.manager.options], ["B"])

    def test_rename_option_rejects_bad_names(self):
        self.manager.add_option("A")
        self.manager.add_option("B")

        self.assertFalse(self.manager.rename_option("A", "")[0])
        self.assertFalse(self.manager.rename_option("A", "   ")[0])
        self.assertFalse(self.manager.rename_option("A", "B")[0])
        self.assertFalse(self.manager.rename_option("A", "字" * 30)[0])
        self.assertFalse(self.manager.rename_option("没有这一项", "C")[0])
        self.assertEqual([o.name for o in self.manager.options], ["A", "B"])
        # 改成同名视为成功但不变
        ok, _ = self.manager.rename_option("A", "A")
        self.assertTrue(ok)

    def test_set_group_moves_and_keeps_total(self):
        self.manager.add_option("A", "饭")
        self.manager.add_option("B", "饭")
        self.manager.add_option("C", "面")

        ok, msg = self.manager.set_group_by_name("A", "面")
        self.assertTrue(ok, msg)
        self.assertEqual(self.manager.options[0].group, "面")
        self.assertIn("面", [g["name"] for g in self.manager.get_groups()])
        self.assertAlmostEqual(sum(o.probability for o in self.manager.options), 1.0, places=4)

        # 清空分组名等于回到「未分类」
        ok, msg = self.manager.set_group_by_name("A", "  ")
        self.assertTrue(ok, msg)
        self.assertEqual(self.manager.options[0].group, lunch_app.UNGROUPED)

if __name__ == '__main__':
    unittest.main()

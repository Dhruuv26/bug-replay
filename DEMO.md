# 2-minute demo
1. "A user says your checkout broke. You have no idea what they did." Open the dashboard and click the demo button.
2. Open the demo shop. Add a product, type a one-word name, place the order. Nothing visibly happens.
3. Refresh the dashboard. Point at the error and its count.
4. Press Play. Show that the name is masked, then click the red marker on the Console lane.
5. Generate the test, show the "can't reproduce" list, run it: it fails with the same error.
6. Fix the line in App.tsx and rerun: it passes. Undo the fix afterwards.

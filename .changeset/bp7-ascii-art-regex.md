---
'@qualweb/best-practices': patch
---

QW-BP7 now detects ASCII art in titles: four or more punctuation characters in a row, or a title made only of punctuation (an ellipsis on its own still passes). Its pattern was written in PHP syntax and never matched in JavaScript, so every title passed.

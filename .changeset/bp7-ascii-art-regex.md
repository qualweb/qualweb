---
'@qualweb/best-practices': patch
---

QW-BP7 now detects ASCII art in titles (four or more punctuation characters in a row). Its pattern was written in PHP syntax and never matched in JavaScript, so every title passed.

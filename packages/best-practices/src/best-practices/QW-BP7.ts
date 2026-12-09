import type { QWElement } from '@qualweb/qw-element';
import { ElementExists } from '@qualweb/util/applicability';
import { Test, Verdict } from '@qualweb/core/evaluation';
import { BestPractice } from '../lib/BestPractice.object';


class QW_BP7 extends BestPractice {
  @ElementExists
  execute(element: QWElement): void {
    const test = new Test();

    const titleText = element.getElementText().replace(/\s/g, '');

    // Four or more ASCII punctuation characters in a row (whitespace is
    // stripped above), the same class as POSIX [[:punct:]]. This was once
    // written as the PHP/PCRE pattern '@([[:punct:]]{4,})@iU', which
    // JavaScript reads as a different expression, so it never matched.
    const regExp = /[!-/:-@[-`{-~]{4,}/;
    if (!regExp.test(titleText)) {
      test.verdict = Verdict.PASSED;
      test.resultCode = `P1`;
    } else {
      test.verdict = Verdict.FAILED;
      test.resultCode = `F1`;
    }

    test.addElement(element);
    this.addTestResult(test);
  }
}

export { QW_BP7 };

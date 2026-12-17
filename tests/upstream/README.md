# OpenUI upstream conformance cases

`cases.json` preserves the original UTF-8 contents of every .oui, chunks, expected,
patch, validation and interaction file under the 1.0 fixture directories, grouped
as one JSON document for portability. The top-level library is the parsed
library.json. The upstream package tag and tree:
[lang-core 1.3.0, fa0fc41](https://github.com/thesysdev/openui/tree/fa0fc4132318cb869f4bca0d3193188f71f60fd4/spec/fixtures/1.0).
The 1.1 language document points at these cases. No fabricated “1.1 suite”.

`../upstream.test.ts` adapts the upstream MIT-licensed
[canonical comparator](https://github.com/thesysdev/openui/blob/fa0fc4132318cb869f4bca0d3193188f71f60fd4/packages/lang-core/src/__tests__/conformance.test.ts)
to Node's test runner. Level 1 exercises the parser, evaluator and merger used by
this package and Switchyard's validation function. Level 2 injects the test library
into the real OpenUIMessage and ControlTree, setting real Babylon InputText.text or
notifying a real Button's click Observable. This headless step does not exercise
picking. The separate browser suite uses actual pointer, keyboard and shader paths.

Copyright © 2011–2024 Thesys Inc. See [LICENSE](LICENSE).

import argparse
import json
import time
import urllib.error
import urllib.request
from pathlib import Path
from uuid import uuid4


ROOT = Path(__file__).resolve().parents[1]
CASES_PATH = ROOT / "evals" / "cases.json"


def request_answer(api_url: str, question: str) -> dict:
    body = json.dumps(
        {"question": question, "conversation_id": str(uuid4())}
    ).encode("utf-8")
    request = urllib.request.Request(
        f"{api_url.rstrip('/')}/chat",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=90) as response:
        return json.loads(response.read().decode("utf-8"))


def main() -> int:
    parser = argparse.ArgumentParser(description="Run the profile-grounding evaluation set.")
    parser.add_argument("--url", default="http://127.0.0.1:8000", help="Backend base URL")
    parser.add_argument(
        "--delay",
        type=float,
        default=3.1,
        help="Seconds between cases; the default respects the API's 20/minute limit",
    )
    args = parser.parse_args()
    if args.delay < 0:
        parser.error("--delay must not be negative.")
    cases = json.loads(CASES_PATH.read_text(encoding="utf-8"))
    passed = 0
    expected_source_count = 0
    matched_source_count = 0
    refusal_cases = 0
    refused_cases = 0
    false_source_cases = 0

    for index, case in enumerate(cases, start=1):
        try:
            result = request_answer(args.url, case["question"])
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
            print(f"Case {index}: request failed: {error}")
            return 1
        returned_sources = {source["id"] for source in result.get("sources", [])}
        expected_sources = set(case["expected_sources"])
        expected_source_count += len(expected_sources)
        matched_source_count += len(expected_sources & returned_sources)
        has_expected_sources = expected_sources.issubset(returned_sources)
        no_unsupported_sources = returned_sources.issubset(expected_sources)
        if returned_sources - expected_sources:
            false_source_cases += 1
        answer = result.get("answer", "").lower()
        if case.get("must_decline"):
            refusal_cases += 1
            did_refuse = (
                "don't have enough information" in answer
                or "not provided" in answer
                or "not in the profile" in answer
            )
            refused_cases += int(did_refuse)
        else:
            did_refuse = True
        passed_case = has_expected_sources and no_unsupported_sources and did_refuse
        passed += int(passed_case)
        print(f"{'PASS' if passed_case else 'FAIL'} {index:02d}: {case['question']}")
        if not passed_case:
            print(
                f"  expected={sorted(expected_sources)} "
                f"returned={sorted(returned_sources)}"
            )
        if index < len(cases) and args.delay:
            time.sleep(args.delay)

    total = len(cases)
    source_recall = matched_source_count / expected_source_count if expected_source_count else 1
    refusal_rate = refused_cases / refusal_cases if refusal_cases else 1
    print(
        f"\nCases passed: {passed}/{total} ({passed / total:.1%})"
        f"\nExpected-source recall: {source_recall:.1%}"
        f"\nUnknown/off-topic refusal rate: {refusal_rate:.1%}"
        f"\nCases with unexpected sources: {false_source_cases}"
    )
    return 0 if passed == total else 1


if __name__ == "__main__":
    raise SystemExit(main())

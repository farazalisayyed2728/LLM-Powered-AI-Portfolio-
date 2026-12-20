import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import UUID, uuid4

from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend import main


class BackendTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temp_dir.name) / "chats.sqlite3"
        self.database_patch = patch.object(main, "DATABASE_PATH", self.database_path)
        self.database_patch.start()
        main.init_database()

    def tearDown(self):
        self.database_patch.stop()
        self.temp_dir.cleanup()

    def test_profile_loads_from_the_structured_json_file(self):
        profile = main.get_profile()
        self.assertEqual(profile["personal_information"]["full_name"], "Faraz Ali")
        self.assertIn("projects", profile)

    def test_source_catalog_uses_only_profile_sections_and_project_names(self):
        catalog = main.build_source_catalog(
            {
                "education": [],
                "skills": {"backend_and_api": []},
                "projects": [{"name": "Sample Project"}],
            }
        )
        self.assertIn("education", catalog)
        self.assertIn("skills_backend_and_api", catalog)
        self.assertIn("project_sample_project", catalog)
        self.assertEqual(catalog["project_sample_project"].label, "Project: Sample Project")

    def test_unknown_source_markers_are_removed_and_never_returned(self):
        answer, sources, confidence = main._sources_and_clean_answer(
            "Supported claim [src:education] and fake [src:made_up].",
            {"education": []},
        )
        self.assertEqual(answer, "Supported claim and fake.")
        self.assertEqual([source.id for source in sources], ["education"])
        self.assertEqual(confidence, "medium")

    def test_history_is_limited_to_the_most_recent_ten_messages(self):
        conversation_id = str(uuid4())
        for index in range(6):
            main.save_exchange(conversation_id, f"Question {index}", f"Answer {index}", [])
        history = main.load_history(conversation_id)
        self.assertEqual(len(history), main.MAX_HISTORY)
        self.assertEqual(history[0]["content"], "Question 1")
        self.assertEqual(history[-1]["content"], "Answer 5")

    def test_history_is_loaded_from_database_not_client_supplied_roles(self):
        messages = main._messages(
            {"education": []},
            [{"role": "user", "content": "Earlier question"}],
            "Follow up",
        )
        self.assertEqual([message["role"] for message in messages], ["system", "user", "user"])
        self.assertNotIn("system", [message["role"] for message in messages[1:]])

    def test_blank_question_and_short_job_description_are_rejected(self):
        with self.assertRaises(ValidationError):
            main.ChatRequest(question="  ", conversation_id=uuid4())
        with self.assertRaises(ValidationError):
            main.MatchRequest(job_description="short")

    def test_rate_limit_returns_429_after_configured_request_count(self):
        main._rate_hits.clear()
        request = SimpleNamespace(client=SimpleNamespace(host="test-client"))
        with patch.object(main.time, "monotonic", return_value=100):
            for _ in range(main.RATE_LIMIT):
                main.rate_limit(request)
            with self.assertRaises(HTTPException) as raised:
                main.rate_limit(request)
        self.assertEqual(raised.exception.status_code, 429)
        main._rate_hits.clear()

    def test_exchange_persists_both_messages_and_sources(self):
        conversation_id = str(uuid4())
        source = main.Source(id="education", label="Education")
        main.save_exchange(conversation_id, "Question", "Answer", [source])
        history = main.load_history(conversation_id)
        self.assertEqual(history, [
            {"role": "user", "content": "Question"},
            {"role": "assistant", "content": "Answer"},
        ])
        chats = main.list_chats([uuid4(), UUID(conversation_id)])
        self.assertEqual(chats[0]["messages"][1]["sources"], [source.model_dump()])

    def test_deleting_a_conversation_also_deletes_its_messages(self):
        conversation_id = uuid4()
        main.save_exchange(str(conversation_id), "Question", "Answer", [])
        main.delete_chat(conversation_id)
        self.assertEqual(main.list_chats([conversation_id]), [])
        self.assertEqual(main.load_history(str(conversation_id)), [])

    def test_api_health_and_conversation_visibility(self):
        with TestClient(main.app) as client:
            self.assertEqual(client.get("/health").json(), {"status": "ok"})
            self.assertEqual(client.get("/chats").json(), [])
            self.assertEqual(
                client.get(f"/chats?ids={uuid4()}").json(),
                [],
            )

    def test_root_serves_frontend_assets(self):
        with TestClient(main.app) as client:
            page = client.get("/")
            self.assertEqual(page.status_code, 200)
            self.assertIn("Faraz AI", page.text)
            self.assertEqual(client.get("/styles.css").status_code, 200)

    def test_postgres_mode_uses_postgres_placeholders(self):
        connection = Mock()
        with patch.object(main, "DATABASE_URL", "postgresql://example/db"):
            main._execute(connection, "SELECT * FROM messages WHERE id = ?", (1,))
        connection.execute.assert_called_once_with(
            "SELECT * FROM messages WHERE id = %s", (1,)
        )

    def test_chat_stream_returns_answer_and_persists_conversation(self):
        conversation_id = uuid4()
        chunk = SimpleNamespace(
            choices=[
                SimpleNamespace(
                    delta=SimpleNamespace(
                        content="Faraz is pursuing an MCA. [src:education]"
                    )
                )
            ]
        )
        fake_client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(create=lambda **_: iter([chunk]))
            )
        )
        with patch.object(main, "get_client", return_value=fake_client):
            with TestClient(main.app) as client:
                response = client.post(
                    "/chat/stream",
                    json={
                        "question": "What is Faraz studying?",
                        "conversation_id": str(conversation_id),
                    },
                )
                self.assertEqual(response.status_code, 200)
                self.assertIn("event: metadata", response.text)
                self.assertIn('"label": "Education"', response.text)
                saved = client.get(f"/chats?ids={conversation_id}").json()
                self.assertEqual(saved[0]["messages"][1]["content"], "Faraz is pursuing an MCA.")

    def test_job_match_discards_source_ids_not_in_profile_catalog(self):
        model_output = json.dumps(
            {
                "summary": "The candidate's profile is relevant.",
                "matching_skills": ["Python", "Rust"],
                "gaps": ["Not specified"],
                "relevant_projects": ["Imaginary project"],
                "source_ids": ["education", "invented_source"],
            }
        )
        fake_client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(
                    create=lambda **_: SimpleNamespace(
                        choices=[SimpleNamespace(message=SimpleNamespace(content=model_output))]
                    )
                )
            )
        )
        with patch.object(main, "get_client", return_value=fake_client):
            result = main.match_job_description(
                main.MatchRequest(
                    job_description="A backend role requiring Python and API development. " * 2,
                    conversation_id=uuid4(),
                )
            )
        self.assertEqual([source["id"] for source in result["sources"]], ["education"])
        self.assertEqual(result["matching_skills"], ["Python"])
        self.assertEqual(result["relevant_projects"], [])
        self.assertNotIn("source_ids", result)


if __name__ == "__main__":
    unittest.main()

"""Exercise HTTP and Socket.IO after dependency upgrades without touching local data."""
import os
import unittest
import uuid
from unittest.mock import Mock, patch

from peewee import SqliteDatabase

# app.py opens its database at import time. Keep that initialization in memory.
with patch.dict(os.environ, {"FLASK_DEBUG": "1"}), patch(
    "peewee.SqliteDatabase", return_value=SqliteDatabase(":memory:")
):
    import app as application

from gamestate.game_manager import GameManager
from gamestate.models import StoredGame, database_proxy


class AppIntegrationTestCase(unittest.TestCase):
    def setUp(self):
        self.database = SqliteDatabase(":memory:")
        database_proxy.initialize(self.database)
        self.database.connect()
        self.database.create_tables([StoredGame])
        application.gm = GameManager()
        application.connections.clear()
        application.client_connections.clear()
        application.app.config["TESTING"] = True
        self.clients = []

    def tearDown(self):
        for client in self.clients:
            if client.is_connected():
                client.disconnect()
        self.database.close()

    def new_player(self, game, name, client_id=None, spectator=False):
        client = application.socketio.test_client(
            application.app, flask_test_client=application.app.test_client()
        )
        self.clients.append(client)
        data = {"game": game, "name": name, "spectator": spectator}
        if client_id is not None:
            data["clientId"] = client_id
        info = client.emit("join", data, callback=True)
        self.assertEqual(info["name"], "Upgrade regression")
        return client

    def latest_state(self, client):
        states = [event["args"][0] for event in client.get_received()
                  if event["name"] == "state"]
        self.assertTrue(states)
        return states[-1]

    def test_two_players_vote_reveal_reset_and_disconnect(self):
        response = application.app.test_client().post("/create", json={
            "name": "Upgrade regression", "deck": "FIBONACCI"
        })
        self.assertEqual(response.status_code, 200)
        game = response.get_data(as_text=True)
        first = self.new_player(game, "A")
        second = self.new_player(game, "B")
        first.emit("pick_card", {"card": 5}, callback=True)
        second.emit("pick_card", {"card": 3}, callback=True)
        first.emit("reveal_cards", callback=True)
        for client in self.clients:
            state = self.latest_state(client)
            self.assertEqual(sorted(player["hand"] for player in state.values()), [3, 5])
        self.assertTrue(application.gm.get(game).info()["revealed"])
        second.emit("end_turn", callback=True)
        for client in self.clients:
            state = self.latest_state(client)
            self.assertTrue(all(player.get("hand") is None for player in state.values()))
        self.assertFalse(application.gm.get(game).info()["revealed"])
        first.disconnect()
        second.disconnect()
        self.assertNotIn(game, application.gm.games)

    def test_retried_join_preserves_player_and_vote_then_cleans_up(self):
        game = application.gm.create("Upgrade regression")
        player = self.new_player(game, "A")
        player_id = next(iter(application.gm.get(game).state()))
        player.emit("pick_card", {"card": 5}, callback=True)
        for _ in range(5):
            info = player.emit("join", {
                "game": game, "name": "A", "spectator": False
            }, callback=True)
            self.assertEqual(info["playerId"], player_id)
        self.assertEqual(len(application.gm.get(game).state()), 1)
        self.assertEqual(application.gm.get(game).get_player(player_id).get_hand(), 5)
        player.disconnect()
        self.assertNotIn(game, application.gm.games)
        self.assertEqual(application.connections, {})

    def test_reconnect_replaces_old_connection_without_merging_same_name_spectator(self):
        game = application.gm.create("Upgrade regression")
        spectator = self.new_player(game, "A", str(uuid.uuid4()), spectator=True)
        token = str(uuid.uuid4())
        player = self.new_player(game, "A", token)
        for _ in range(20):
            previous = player
            player = self.new_player(game, "A", token)
            self.assertFalse(previous.is_connected())
            self.assertTrue(spectator.is_connected())
            state = self.latest_state(spectator)
            self.assertEqual(len(state), 2)
            self.assertEqual(sum(p["spectator"] for p in state.values()), 1)
            self.assertEqual(len(application.connections), 2)
            self.assertNotIn(token, str(state))
        player.disconnect()
        self.assertEqual(len(self.latest_state(spectator)), 1)
        spectator.disconnect()
        self.assertEqual(application.connections, {})
        self.assertEqual(application.client_connections, {})

    def test_different_tabs_with_same_name_remain_distinct_players(self):
        game = application.gm.create("Upgrade regression")
        first = self.new_player(game, "A", str(uuid.uuid4()))
        second = self.new_player(game, "A", str(uuid.uuid4()))
        self.assertTrue(first.is_connected())
        self.assertEqual(len(self.latest_state(second)), 2)

    def test_same_tab_token_can_join_different_games(self):
        first_game = application.gm.create("Upgrade regression")
        second_game = application.gm.create("Upgrade regression")
        token = str(uuid.uuid4())
        first = self.new_player(first_game, "A", token)
        second = self.new_player(second_game, "A", token)
        self.assertTrue(first.is_connected())
        self.assertTrue(second.is_connected())
        self.assertEqual(len(application.gm.get(first_game).state()), 1)
        self.assertEqual(len(application.gm.get(second_game).state()), 1)

    def test_joining_another_room_removes_previous_membership(self):
        first_game = application.gm.create("Upgrade regression")
        second_game = application.gm.create("Upgrade regression")
        observer = self.new_player(first_game, "Observer", spectator=True)
        player = self.new_player(first_game, "A", str(uuid.uuid4()))
        response = player.emit("join", {
            "game": second_game, "name": "A", "spectator": False,
            "clientId": str(uuid.uuid4())
        }, callback=True)
        self.assertIn("playerId", response)
        self.assertEqual(len(self.latest_state(observer)), 1)
        self.assertEqual(len(application.gm.get(second_game).state()), 1)
        player.disconnect()
        self.assertNotIn(second_game, application.gm.games)

    def test_failed_join_does_not_overwrite_existing_membership(self):
        game = application.gm.create("Upgrade regression")
        player = self.new_player(game, "A", str(uuid.uuid4()))
        response = player.emit("join", {
            "game": str(uuid.uuid4()), "name": "A", "spectator": False
        }, callback=True)
        self.assertTrue(response["error"])
        self.assertEqual(len(application.gm.get(game).state()), 1)
        player.disconnect()
        self.assertNotIn(game, application.gm.games)

    def test_disconnect_without_join_is_harmless(self):
        client = application.socketio.test_client(application.app)
        self.clients.append(client)
        with patch.dict(application.socketio.exception_handlers) as handlers:
            errors = handlers['/'] = Mock()
            client.disconnect()
        errors.assert_not_called()
        self.assertEqual(application.connections, {})

    def test_four_players_and_c_spectator_stay_separate_across_reconnects(self):
        game = application.gm.create("Upgrade regression")
        for name in ["A", "B", "D"]:
            self.new_player(game, name, str(uuid.uuid4()))
        c_token, observer_token = str(uuid.uuid4()), str(uuid.uuid4())
        player = self.new_player(game, "C", c_token)
        observer = self.new_player(game, "C", observer_token, spectator=True)
        for _ in range(10):
            previous_player, previous_observer = player, observer
            player = self.new_player(game, "C", c_token)
            observer = self.new_player(game, "C", observer_token, spectator=True)
            self.assertFalse(previous_player.is_connected())
            self.assertFalse(previous_observer.is_connected())
            state = self.latest_state(observer)
            self.assertEqual(len(state), 5)
            self.assertEqual(sorted(p["name"] for p in state.values() if not p["spectator"]), ["A", "B", "C", "D"])
            self.assertEqual([p["name"] for p in state.values() if p["spectator"]], ["C"])

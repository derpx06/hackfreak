/** Stands around every screen: one that breaks says so and can be tried again, and the rest of the app goes on. */
import { router } from "expo-router";
import { Component, type ReactElement } from "react";
import { ScrollView } from "react-native";
import { Quiet } from "./quiet";
import { Button } from "./ui";

export class Guard extends Component<{ children: ReactElement }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  componentDidCatch(e: Error) {
    console.warn(`a screen broke: ${e.message}`);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
        <Quiet mood="lost" title="This page did not open" text="Something in it went wrong. The rest of the app still works." action="Try again" onPress={() => this.setState({ broken: false })} />
        {router.canGoBack() && <Button quiet title="Go back" onPress={() => router.back()} style={{ alignSelf: "center" }} />}
      </ScrollView>
    );
  }
}

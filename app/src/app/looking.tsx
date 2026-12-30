/** Finding a team for one hackathon: the people who want one, and the teams with room. */
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { useAccount } from "@/account";
import { Aurora } from "@/components/aurora";
import { PAD, PAGE } from "@/components/event-list";
import { FindPeople } from "@/components/find-people";
import { Switch } from "@/components/form";
import { Quiet } from "@/components/quiet";
import { SignIn } from "@/components/sign-in";
import { inside, startTeam, TeamList, useTeams } from "@/components/teams";
import { Button, Segments, T } from "@/components/ui";
import { useData } from "@/data";
import { space, useColors } from "@/theme";

export default function Looking() {
  const c = useColors();
  const { event = "", tab = "" } = useLocalSearchParams<{ event?: string; tab?: string }>();
  const { me, act, reload } = useAccount();
  const { events, ready } = useData();
  const title = events.find((e) => e.id === event)?.title;
  const { found, load } = useTeams(event);
  const listed = !!me?.lookingFor.includes(event);
  const own = found?.teams.find(inside);
  const mine = own?.you === "owner" && own.spots > 0 ? own : undefined;
  const open = found?.teams.filter((t) => t.live && t.open && t.spots > 0 && !inside(t)).length ?? 0;

  const publish = async () => {
    await act({ do: listed ? "unlook" : "look", event });
    await reload();
  };
  // one line: a switch to be found, or how many your own team still needs
  const lead = own ? (
    <T v="small" tone="muted">{mine ? `${mine.spots} ${mine.spots === 1 ? "spot" : "spots"} left on your team. Best fits come first.` : "You have a team here."}</T>
  ) : (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <View style={{ flex: 1 }}><Switch title="List me here" note="Teams can then invite you." on={listed} onPress={publish} /></View>
      <Button quiet small title="Start a team" onPress={() => startTeam(event)} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: title ?? "Find a team" }} />
      <Aurora />
      {!me ? <ScrollView><SignIn /></ScrollView>
      : !me.ready ? <Quiet mood="wave" title="First, tell people who you are" text="What you do, and what you are good at. It takes a minute, and it is how teams choose." action="Make my profile" onPress={() => router.push("/profile")} />
      : ready && !title && !own ? <Quiet mood="lost" title="This hackathon has closed" text="Its registration has ended. Teams you are on are under People." action="See your teams" onPress={() => router.dismissTo({ pathname: "/people", params: { tab: "teams" } })} />
      : (
        <>
          <View style={{ paddingHorizontal: PAD, paddingTop: space.sm, paddingBottom: space.md, width: "100%", maxWidth: PAGE, alignSelf: "center" }}>
            <Segments at={tab} onPick={(key) => router.setParams({ tab: key })} of={[["", "People"], ["teams", open ? `Teams (${open})` : "Teams"]]} />
          </View>
          {tab === "teams" ? <TeamList event={event} /> : <FindPeople event={event} lead={lead} {...(mine && { team: mine, invited: load })} />}
        </>
      )}
    </View>
  );
}

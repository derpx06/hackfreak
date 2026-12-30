/** Finding a team for one hackathon: the people who want one, and the teams with room. */
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { useAccount } from "@/account";
import { Aurora } from "@/components/aurora";
import { PAD, PAGE } from "@/components/event-list";
import { FindPeople } from "@/components/find-people";
import { Quiet } from "@/components/quiet";
import { SignIn } from "@/components/sign-in";
import { inside, startTeam, TeamList, useTeams } from "@/components/teams";
import { Button, Segments, T } from "@/components/ui";
import { useData } from "@/data";
import { radius, space, useColors } from "@/theme";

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
  const lead = own ? <T v="small" tone="muted">{mine ? `${mine.spots} ${mine.spots === 1 ? "spot" : "spots"} left on your team. Invite someone.` : "You have a team here."}</T> : undefined;
  // the two ways in, side by side, until one of them is taken
  const ways = !own && found && (
    <View style={{ gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low }}>
      <T v="title">{listed ? "You are on the list" : "How do you want to start?"}</T>
      <T v="small" tone="muted">{listed ? "Teams can find you here and invite you. You can say hi to people too." : "Join one and teams can invite you, or start your own and pick who joins."}</T>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button small quiet={listed} title={listed ? "Take me off" : "Join a team"} style={{ flex: 1 }} onPress={publish} />
        <Button small quiet title="Start a team" style={{ flex: 1 }} onPress={() => startTeam(event)} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: title ?? "Find a team" }} />
      <Aurora />
      {!me ? <ScrollView><SignIn /></ScrollView>
      : !me.ready ? <Quiet mood="wave" title="First, say what you do" text="Tap a few skills, and teams know what you bring. It takes under a minute." action="Start" onPress={() => router.push("/profile")} />
      : ready && !title && !own ? <Quiet mood="lost" title="This hackathon has closed" text="Its registration has ended. Teams you are on are under People." action="See your teams" onPress={() => router.dismissTo({ pathname: "/people", params: { tab: "teams" } })} />
      : (
        <>
          <View style={{ paddingHorizontal: PAD, paddingTop: space.sm, paddingBottom: space.md, width: "100%", maxWidth: PAGE, alignSelf: "center", gap: space.md }}>
            {ways}
            <Segments at={tab} onPick={(key) => router.setParams({ tab: key })} of={[["", "People"], ["teams", open ? `Teams (${open})` : "Teams"]]} />
          </View>
          {tab === "teams" ? <TeamList event={event} changed={load} /> : <FindPeople event={event} {...(lead && { lead })} quiet {...(mine && { team: mine, invited: load })} />}
        </>
      )}
    </View>
  );
}

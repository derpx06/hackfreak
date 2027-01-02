/** Finding a team for one hackathon: the people who want one, and the teams with room. */
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { useAccount } from "@/account";
import { Aurora } from "@/components/aurora";
import { PAD, PAGE } from "@/components/event-list";
import { FindPeople } from "@/components/find-people";
import { FirstTime } from "@/components/first-time";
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
  const lead = own ? <T v="small" tone="muted">{mine ? `${mine.spots} ${mine.spots === 1 ? "spot" : "spots"} left on your team. Invite someone.` : "You have a team here."}</T> : undefined;
  // the two ways in, until one of them is taken
  const ways = !own && found && (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button small quiet={listed} icon={listed ? "check" : "team"} title={listed ? "You are listed" : "I want a team"} label={listed ? "You are listed. Take me off" : "I want a team"} style={{ flex: 1 }} onPress={publish} />
        <Button small quiet icon="plus" title="Start a team" style={{ flex: 1 }} onPress={() => startTeam(event)} />
      </View>
      {listed && <T v="small" tone="muted" style={{ textAlign: "center" }}>Teams can invite you now. Say hi to people too.</T>}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: title ?? "Find a team" }} />
      <Aurora />
      {!me ? <ScrollView><SignIn /></ScrollView>
      : !me.ready ? <FirstTime />
      : ready && !title && !own ? <Quiet mood="lost" title="This hackathon has closed" text="Its registration has ended. Teams you are on are under People." action="See your teams" onPress={() => router.dismissTo({ pathname: "/people", params: { tab: "teams" } })} />
      : (
        <>
          <View style={{ paddingHorizontal: PAD, paddingTop: space.sm, paddingBottom: space.md, width: "100%", maxWidth: PAGE, alignSelf: "center", gap: space.md }}>
            {ways}
            <Segments at={tab} onPick={(key) => router.setParams({ tab: key })} of={[["", "People"], ["teams", open ? `Teams (${open})` : "Teams"]]} />
          </View>
          {tab === "teams" ? <TeamList event={event} changed={load} /> : <FindPeople event={event} {...(lead && { lead })} {...(mine && { team: mine, invited: load })} />}
        </>
      )}
    </View>
  );
}

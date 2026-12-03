// The Friends board of the Ranking screen: its state (the page, scroll, cursor, ⋯ menu, sort, what's typed and the
// latest news), what it shows, and what the keys, taps, wheel and swipes do on it. What it does to friends goes to
// the server through the account (Account.friendCall), which fetches the list again after each change.
import type { Account } from './account';
import type { Input } from '@/input/input';
import { FRIENDS_PAGES, LINE_BUTTONS, fieldInside, friendsBoxes } from '@/render/screens/friends-screen';
import type { FriendEntry, FriendLine, FriendPerson, FriendRequest, FriendsPage, FriendsView, Layout } from '@/types';

/** The ways the friend list can be sorted (favourites always come first). */
const SORTS = ['ONLINE FIRST', 'NAME', 'LEVEL', 'TROPHIES'] as const;

/** How often the list is fetched again while it shows (ms), so friends coming and going show. */
const POLL = 15_000;

/** How long a line of news stays (ms). */
const NOTE_TIME = 4000;

/** Where a friend is, as a word and a colour, and how near the top "online first" puts them. */
const STATUS = {
    online: { text: 'Online', color: '#5be35b', order: 0 },
    lobby: { text: 'In Lobby', color: '#ffd45c', order: 1 },
    match: { text: 'In Match', color: '#ffd45c', order: 2 },
    offline: { text: 'Offline', color: '#b9a8d8', order: 3 },
} as const;

/** How long ago `iso` was, briefly: just now, 5m, 2h, 3d. */
function ago(iso: string): string {
    const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
}

/** Something the board can do to someone on a line. */
type Act = 'chat' | 'gift' | 'favorite' | 'remove' | 'block' | 'accept' | 'decline' | 'unblock' | 'cancel';

/** A line of the ⋯ menu: what it says and does, and whether it asks to be tapped again first. */
interface MenuItem {
    label: string;
    act: Act | null;
    confirm?: string;
}

/** The Friends board. */
export class FriendsBoard {
    page: FriendsPage = 'list';
    private start = 0;
    private cursor = 0;
    /** The ⋯ menu: whose line it's on (an index into the lines), the item lit, and the one waiting to be confirmed. */
    private menu: { line: number; index: number; confirm: number } | null = null;
    private sort = 0;
    private search = '';
    private addText = '';
    private note = '';
    private noteGood = true;
    private noteAt = 0;
    private polledAt = 0;
    private busy = false;
    /** The wheel turned toward the next line, whether the scroll bar is held, and where a swipe began. */
    private wheel = 0;
    private bar = false;
    private swipe: { y: number; start: number } | null = null;

    /**
     * Work through `account`; `ui` plays a menu sound, and `chatWith` opens the chat panel on a private conversation
     * with a friend.
     */
    constructor(
        private account: Account,
        private ui: (s: 'tick' | 'ok') => void,
        private chatWith: (id: number) => void,
    ) {}

    /** Show the board (on `page`, or the one it was on), and fetch the list. */
    open(page: FriendsPage = this.page): void {
        this.page = page;
        this.start = 0;
        this.cursor = 0;
        this.menu = null;
        this.polledAt = performance.now();
        void this.account.refreshFriends();
    }

    /** How many requests are waiting for an answer. */
    get requests(): number {
        return this.account.friends?.incoming.length ?? 0;
    }

    /** The lines of the page showing: friends (searched and sorted), requests sent or waiting, or who's blocked. */
    private lines(): FriendLine[] {
        const f = this.account.friends;
        if (!f) return [];
        if (this.page === 'list') {
            const q = this.search.trim().toLowerCase().replace(/^#/, '');
            const shown = f.friends.filter(x => !q || x.name.toLowerCase().includes(q) || String(x.id) === q);
            const by = SORTS[this.sort];
            shown.sort(
                (a, b) =>
                    Number(b.favorite) - Number(a.favorite) ||
                    (by === 'ONLINE FIRST' ? STATUS[a.status].order - STATUS[b.status].order : 0) ||
                    (by === 'LEVEL' ? b.level - a.level : 0) ||
                    (by === 'TROPHIES' ? b.trophies - a.trophies : 0) ||
                    a.name.localeCompare(b.name),
            );
            return shown.map(friendLine);
        }
        if (this.page === 'add') return f.outgoing.map(r => requestLine(r, `Sent ${ago(r.at)}`));
        if (this.page === 'requests') return f.incoming.map(r => requestLine(r, `Asked ${ago(r.at)}`));
        return f.blocked.map(blockedLine);
    }

    /** The ⋯ menu's items for a line of the page showing. */
    private items(line: FriendLine): MenuItem[] {
        switch (this.page) {
            case 'list':
                return [
                    { label: 'CHAT', act: 'chat' },
                    { label: line.giftSent ? 'GIFT SENT TODAY' : 'SEND A GIFT', act: line.giftSent ? null : 'gift' },
                    { label: line.favorite ? 'UNSTAR' : 'STAR AS FAVOURITE', act: 'favorite' },
                    { label: 'REMOVE FRIEND', act: 'remove', confirm: 'CONFIRM REMOVE?' },
                    { label: 'BLOCK', act: 'block', confirm: 'CONFIRM BLOCK?' },
                ];
            case 'requests':
                return [
                    { label: 'ACCEPT', act: 'accept' },
                    { label: 'DECLINE', act: 'decline' },
                    { label: 'BLOCK', act: 'block', confirm: 'CONFIRM BLOCK?' },
                ];
            case 'add':
                return [{ label: 'CANCEL REQUEST', act: 'cancel' }];
            default:
                return [{ label: 'UNBLOCK', act: 'unblock' }];
        }
    }

    /** What the board draws; `live` when the page's own input lies over the text box. */
    view(live: boolean): FriendsView {
        const f = this.account.friends;
        const lines = this.lines();
        if (this.note && performance.now() - this.noteAt > NOTE_TIME) this.note = '';
        const menu = this.menu && lines[this.menu.line];
        let message = '';
        if (!f)
            message = this.account.friendsFailed
                ? 'Friends live on the game server.\nConnect to add friends and see them here.'
                : 'Loading your friends…';
        else if (!lines.length && this.page === 'list')
            message = f.friends.length
                ? 'Nobody by that name.\nTry another name, or their ID.'
                : 'No friends yet.\nAdd one by name or ID on Add Friend.';
        return {
            page: this.page,
            lines,
            start: this.start,
            cursor: Math.min(this.cursor, Math.max(0, lines.length - 1)),
            menu: menu
                ? {
                      line: this.menu!.line,
                      items: this.items(menu).map((it, i) =>
                          i === this.menu!.confirm && it.confirm ? it.confirm : it.label,
                      ),
                      index: this.menu!.index,
                  }
                : null,
            count: f?.friends.length ?? 0,
            max: f?.max ?? 50,
            requests: this.requests,
            sort: SORTS[this.sort],
            text: live ? '' : this.page === 'add' ? this.addText : this.search,
            note: this.note,
            noteGood: this.noteGood,
            code: f?.code ?? null,
            stardust: f?.stardust ?? 0,
            message: lines.length ? '' : message,
            live,
        };
    }

    /**
     * Where the page's own input should lie (in view units), what it holds and says while empty, on the pages with a
     * text box; null on the others or while the ⋯ menu is open.
     */
    field(
        layout: Layout,
        h: number,
        bleed: number,
    ): { box: { x: number; y: number; w: number; h: number }; value: string; hint: string } | null {
        if (this.menu || (this.page !== 'list' && this.page !== 'add')) return null;
        const b = friendsBoxes(layout, h, bleed, this.page, null).field;
        if (!b) return null;
        const search = this.page === 'list';
        return {
            box: fieldInside(b, search),
            value: search ? this.search : this.addText,
            hint: search ? 'Search friends by name or ID…' : 'Name or ID (e.g. #1234)…',
        };
    }

    /** What's typed in the page's input. */
    setText(v: string): void {
        if (this.page === 'add') this.addText = v.slice(0, 40);
        else {
            this.search = v.slice(0, 40);
            this.start = 0;
            this.cursor = 0;
        }
    }

    /** Say a line of news for a few seconds. */
    private say(text: string, good: boolean): void {
        this.note = text;
        this.noteGood = good;
        this.noteAt = performance.now();
    }

    /** Ask the player named (or with the ID) in the add box to be friends. */
    async submit(): Promise<void> {
        const q = this.addText.trim();
        if (!q || this.busy) return;
        this.busy = true;
        try {
            const r = await this.account.addFriend(q);
            this.addText = '';
            this.say(r.result === 'friends' ? `You and ${r.name} are friends now!` : `Request sent to ${r.name}`, true);
            this.ui('ok');
        } catch (e) {
            this.say((e as Error).message, false);
        } finally {
            this.busy = false;
        }
    }

    /** Do `act` to the person on `line`. */
    private async run(act: Act, line: FriendLine): Promise<void> {
        if (act === 'chat') {
            this.chatWith(line.id);
            return;
        }
        if (this.busy) return;
        this.busy = true;
        const id = line.id;
        const calls: Record<Exclude<Act, 'chat'>, [string, string, unknown?, string?]> = {
            gift: ['POST', `/friends/${id}/gift`, undefined, `Gift sent: ${line.name} gets stardust`],
            favorite: ['PUT', `/friends/${id}/favorite`, { favorite: !line.favorite }],
            remove: ['DELETE', `/friends/${id}`, undefined, `${line.name} is no longer your friend`],
            block: ['POST', `/friends/${id}/block`, undefined, `${line.name} is blocked`],
            accept: ['POST', `/friends/${id}/accept`, undefined, `You and ${line.name} are friends now!`],
            decline: ['POST', `/friends/${id}/decline`, undefined, 'Request declined'],
            unblock: ['DELETE', `/blocks/${id}`, undefined, `${line.name} is unblocked`],
            cancel: ['POST', `/friends/${id}/cancel`, undefined, 'Request taken back'],
        };
        const [method, path, body, news] = calls[act];
        try {
            await this.account.friendCall(method, path, body);
            if (news) this.say(news, true);
            this.ui('ok');
        } catch (e) {
            this.say((e as Error).message, false);
        } finally {
            this.busy = false;
        }
    }

    /**
     * The keys, taps, wheel and swipes on the board. Answers true when it used Esc itself (to close its menu, or to
     * leave the text box), so the screen shouldn't go back.
     */
    step(pr: Set<string>, input: Input, layout: Layout, h: number, bleed: number): boolean {
        if (performance.now() - this.polledAt > POLL) {
            this.polledAt = performance.now();
            void this.account.refreshFriends();
        }
        const lines = this.lines();
        const n = lines.length;
        const tap = input.tap;
        const shownSlots = friendsBoxes(layout, h, bleed, this.page, null).lines.length;
        const slot = this.menu ? this.menu.line - this.start : 0;
        const boxes = friendsBoxes(
            layout,
            h,
            bleed,
            this.page,
            this.menu && lines[this.menu.line] ? { slot, n: this.items(lines[this.menu.line]).length } : null,
        );
        /** Whether point `p` is in box `b`. */
        const inside = (p: { x: number; y: number }, b: { x: number; y: number; w: number; h: number }) =>
            p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
        // The ⋯ menu takes the keys and taps while it's open.
        if (this.menu) {
            const line = lines[this.menu.line];
            if (!line) {
                this.menu = null;
                return false;
            }
            const items = this.items(line);
            if (pr.has('Escape')) {
                this.menu = null;
                this.ui('tick');
                return true;
            }
            if (['ArrowUp', 'KeyW'].some(k => pr.has(k)))
                this.menu.index = (this.menu.index + items.length - 1) % items.length;
            if (['ArrowDown', 'KeyS'].some(k => pr.has(k))) this.menu.index = (this.menu.index + 1) % items.length;
            let pick = -1;
            if (['Enter', 'Space', 'KeyZ', 'NumpadEnter'].some(k => pr.has(k))) pick = this.menu.index;
            if (tap) {
                pick = boxes.menu.findIndex(b => inside(tap, b));
                if (pick < 0) {
                    this.menu = null;
                    this.ui('tick');
                    return false;
                }
            }
            if (pick >= 0) {
                const it = items[pick];
                this.menu.index = pick;
                if (!it.act) return false;
                if (it.confirm && this.menu.confirm !== pick) {
                    this.menu.confirm = pick;
                    this.ui('tick');
                    return false;
                }
                this.menu = null;
                void this.run(it.act, line);
            }
            return false;
        }
        // The page tabs: Tab steps through them; a tap picks one.
        let page = FRIENDS_PAGES.indexOf(this.page);
        if (pr.has('Tab')) page = (page + 1) % FRIENDS_PAGES.length;
        const onTab = tap ? boxes.tabs.findIndex(b => inside(tap, b)) : -1;
        if (onTab >= 0) page = onTab;
        if (FRIENDS_PAGES[page] !== this.page) {
            this.page = FRIENDS_PAGES[page];
            this.start = this.cursor = 0;
            this.ui('tick');
            return false;
        }
        // The sort button cycles the order (S does too); the add page's SEND (or Enter) asks.
        if (this.page === 'list' && ((tap && boxes.side && inside(tap, boxes.side)) || pr.has('KeyO'))) {
            this.sort = (this.sort + 1) % SORTS.length;
            this.ui('tick');
            return false;
        }
        if (this.page === 'add' && tap && boxes.side && inside(tap, boxes.side)) {
            void this.submit();
            return false;
        }
        // The cursor, and Enter for its line's menu.
        let cur = Math.min(this.cursor, Math.max(0, n - 1));
        if (['ArrowUp', 'KeyW'].some(k => pr.has(k))) cur = Math.max(0, cur - 1);
        if (['ArrowDown', 'KeyS'].some(k => pr.has(k))) cur = Math.min(Math.max(0, n - 1), cur + 1);
        if (cur !== this.cursor) {
            this.cursor = cur;
            if (cur < this.start) this.start = cur;
            if (cur >= this.start + shownSlots) this.start = cur - shownSlots + 1;
            this.ui('tick');
        }
        if (n && ['Enter', 'Space', 'KeyZ', 'NumpadEnter'].some(k => pr.has(k))) {
            this.menu = { line: this.cursor, index: 0, confirm: -1 };
            this.ui('ok');
            return false;
        }
        // A tap on a line's buttons does what it says; ⋯ opens its menu; elsewhere on the line moves the cursor.
        if (tap) {
            for (let k = 0; k < boxes.lines.length; k++) {
                const i = this.start + k;
                if (i >= n) break;
                const which = boxes.buttons[k].findIndex(b => inside(tap, b));
                if (which >= 0) {
                    const kind = LINE_BUTTONS[this.page][which];
                    if (kind === 'more') {
                        this.cursor = i;
                        this.menu = { line: i, index: 0, confirm: -1 };
                        this.ui('ok');
                    } else if (!(kind === 'gift' && lines[i].giftSent)) void this.run(kind as Act, lines[i]);
                    return false;
                }
                if (inside(tap, boxes.lines[k])) this.cursor = i;
            }
        }
        // Scrolling: the ▲ ▼ buttons, the wheel, the scroll bar and a swipe on the lines.
        const max = Math.max(0, n - shownSlots);
        let top = this.start;
        if (tap && inside(tap, boxes.up)) top--;
        if (tap && inside(tap, boxes.down)) top++;
        this.wheel += input.wheel;
        while (Math.abs(this.wheel) >= 60) {
            const d = Math.sign(this.wheel);
            top += d;
            this.wheel -= d * 60;
        }
        const first = boxes.lines[0],
            last = boxes.lines[boxes.lines.length - 1];
        const list = { x: first.x, y: first.y, w: first.w, h: last.y + last.h - first.y };
        if (tap && max > 0 && inside(tap, { ...boxes.bar, x: boxes.bar.x - 6, w: boxes.bar.w + 12 })) this.bar = true;
        if (tap && !this.bar && inside(tap, list)) this.swipe = { y: tap.y, start: top };
        const p = input.pointer;
        if (!p) {
            this.bar = false;
            this.swipe = null;
        } else if (this.bar) {
            top = Math.round(Math.max(0, Math.min(1, (p.y - boxes.bar.y) / boxes.bar.h)) * max);
        } else if (this.swipe) {
            top = this.swipe.start - Math.round((p.y - this.swipe.y) / (list.h / shownSlots));
        }
        this.start = Math.max(0, Math.min(top, max));
        return false;
    }
}

/** A friend as a line: where they are (and, away, how long since they were seen). */
function friendLine(x: FriendEntry): FriendLine {
    const s = STATUS[x.status];
    return {
        ...person(x),
        status: x.status === 'offline' ? `Offline (${ago(x.seen)})` : s.text,
        statusColor: s.color,
        favorite: x.favorite,
        giftSent: x.giftSent,
    };
}

/** A request, in or out, as a line saying when it was sent. */
function requestLine(x: FriendRequest, status: string): FriendLine {
    return { ...person(x), status, statusColor: '#d8b8ff', favorite: false, giftSent: false };
}

/** Someone blocked, as a line. */
function blockedLine(x: FriendPerson): FriendLine {
    return { ...person(x), status: 'Blocked', statusColor: '#ff9db0', favorite: false, giftSent: false };
}

/** Who someone is, for a line. */
function person(x: FriendPerson): Pick<FriendLine, 'id' | 'name' | 'avatar' | 'level'> {
    return { id: x.id, name: x.name, avatar: x.avatar, level: x.level };
}

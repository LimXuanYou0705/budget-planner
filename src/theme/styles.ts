import { StyleSheet, Platform } from 'react-native';
import { createContext } from 'react';
import { colors as C, shadow, radii, tint, applyScheme } from '../../theme';
import { TOP } from '../lib/format';

const makeStyles = () => StyleSheet.create({
  app: { flex: 1, backgroundColor: C.bg, paddingTop: TOP },
  flex: { flex: 1 },
  hidden: { display: 'none' },
  scroll: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 130 },
  addPage: { flex: 1, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 84 },
  addMid: { flex: 1, justifyContent: 'center' },

  subHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, ...shadow.sm },
  subTitle: { fontSize: 17, fontWeight: '800', color: C.ink },
  subHint: { fontSize: 12, color: C.muted, fontWeight: '600', textAlign: 'center', marginBottom: 10 },
  txnSep: { height: 1, backgroundColor: C.line, marginLeft: 52 },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 4 },
  dayHeaderT: { fontSize: 13.5, fontWeight: '800', color: C.ink, letterSpacing: 0.2 },
  dayCount: { fontSize: 11, fontWeight: '800', color: C.muted, backgroundColor: C.line, minWidth: 18, textAlign: 'center', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: 'hidden' },
  daySum: { fontSize: 12.5, fontWeight: '800', marginLeft: 10, fontVariant: ['tabular-nums'] },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 18, marginHorizontal: 4 },
  hLabel: { fontSize: 13, color: C.muted, fontWeight: '600' },
  hTitle: { fontSize: 21, color: C.ink, fontWeight: '800', marginTop: 3, letterSpacing: -0.3 },
  avatar: { borderRadius: 16 },
  avatarFill: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },

  hero: { borderRadius: 28, padding: 24, overflow: 'hidden' },
  heroGlow: { position: 'absolute', right: -40, top: -50, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.18)' },
  heroLabel: { color: 'rgba(255,255,255,0.92)', fontSize: 13, fontWeight: '600' },
  heroBig: { color: '#fff', fontSize: 42, fontWeight: '800', marginTop: 6, letterSpacing: -1.4, fontVariant: ['tabular-nums'] },
  heroCur: { fontSize: 20, fontWeight: '700', color: 'rgba(255,255,255,0.88)' },
  heroWelcome: { color: 'rgba(255,255,255,0.94)', fontSize: 14.5, fontWeight: '500', marginTop: 8, lineHeight: 21 },
  heroTrack: { height: 8, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 999, marginTop: 20, marginBottom: 14, overflow: 'hidden' },
  heroFill: { height: '100%', backgroundColor: '#fff', borderRadius: 999 },
  heroLegend: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)' },
  heroStat: { flex: 1 },
  heroStatL: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600', marginBottom: 3 },
  heroStatV: { color: '#fff', fontSize: 15, fontWeight: '800' },

  quickRow: { flexDirection: 'row', gap: 16, marginTop: 16, paddingHorizontal: 2, paddingVertical: 2 },
  quick: { alignItems: 'center', width: 62 },
  dayNav: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 18 },
  dayNavBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: C.primarySoft },
  dateHero: { alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  dateHeroTitle: { fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
  dateHeroSubRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  dateHeroSub: { fontSize: 12.5, fontWeight: '600', color: C.muted },
  daySummary: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, paddingTop: 10, paddingBottom: 4 },
  daySummaryAmt: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  daySummaryCount: { fontSize: 12.5, color: C.muted, fontWeight: '700' },
  quickIc: { width: 58, height: 58, borderRadius: 18, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', marginBottom: 8, ...shadow.sm },
  quickT: { fontSize: 12, fontWeight: '700', color: C.inkSoft },

  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginBottom: 12, marginHorizontal: 4 },
  sectionT: { fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
  sectionA: { fontSize: 13.5, color: C.primary, fontWeight: '700' },

  card: { backgroundColor: C.card, borderRadius: 22, padding: 18, ...shadow.sm },
  cardTitle: { fontSize: 15, fontWeight: '800', color: C.ink, marginBottom: 16 },

  catCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 20, padding: 15, marginBottom: 11 },
  catIc: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  catTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 9 },
  catName: { fontSize: 14.5, fontWeight: '700', color: C.ink },
  catAmt: { fontSize: 13, fontWeight: '800', color: C.ink },
  catAmtSub: { color: C.muted, fontWeight: '600', fontSize: 12 },
  catFoot: { fontSize: 11.5, fontWeight: '600', color: C.muted, marginTop: 8 },

  track: { backgroundColor: C.line, borderRadius: 999, overflow: 'hidden' },

  pageTitle: { fontSize: 24, fontWeight: '800', color: C.ink, marginVertical: 8, marginHorizontal: 4, letterSpacing: -0.4 },

  incomeCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 20, padding: 16, marginTop: 6 },
  incomeIc: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.positiveSoft, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  incomeLabel: { fontSize: 12.5, color: C.muted, fontWeight: '600' },
  incomeValue: { fontSize: 18, color: C.ink, fontWeight: '800', marginTop: 2 },

  assign: { borderRadius: 24, padding: 22, alignItems: 'center', marginTop: 14, overflow: 'hidden' },
  assignBig: { color: '#fff', fontSize: 32, fontWeight: '800', letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  assignLabel: { fontSize: 13, fontWeight: '600', marginTop: 4 },

  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 9 },
  rowL: { flexDirection: 'row', alignItems: 'center' },
  rowIc: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  rowName: { fontSize: 14.5, fontWeight: '700', color: C.ink },
  pill: { backgroundColor: C.primarySoft, paddingVertical: 7, paddingHorizontal: 13, borderRadius: 11 },
  pillT: { color: C.primary, fontWeight: '800', fontSize: 13 },

  // The border is load-bearing, not decoration. Nothing else in this control
  // draws an edge: what reads as a box is the C.card fill plus shadow.sm, whose
  // offset is purely vertical. On a page that fill sits on C.bg and reads as a
  // surface — but inside a sheet the surface is ALSO C.card, so the fill shows
  // no edge at all and the sheet's ScrollView clips the horizontal shadow,
  // leaving shading on the top and bottom only.
  seg: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 5, marginTop: 6, marginBottom: 8, ...shadow.sm },
  segItem: { flex: 1 },
  segActive: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  segActiveT: { color: '#fff', fontWeight: '800', fontSize: 14 },
  segIdle: { paddingVertical: 12, alignItems: 'center' },
  segIdleT: { color: C.muted, fontWeight: '800', fontSize: 14 },
  // Icon-over-caption variant of segActive/segIdle, for rows of four or five.
  // backgroundColor is set here even though it's transparent: on Android a view
  // that starts with no background gets a plain drawable, and the rounded one it
  // switches to when a colour is added later doesn't pick up borderRadius — so
  // the tile you selected second rendered square.
  typeTile: { borderRadius: 12, paddingVertical: 8, alignItems: 'center', gap: 3, backgroundColor: 'transparent', overflow: 'hidden' },
  typeTileT: { fontWeight: '800', fontSize: 10.5 },

  amountWrap: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', marginTop: 4, marginBottom: 2 },
  amountCur: { fontSize: 20, fontWeight: '700', color: C.muted, marginTop: 8, marginRight: 4 },
  amountNum: { fontSize: 46, fontWeight: '800', color: C.ink, letterSpacing: -2, fontVariant: ['tabular-nums'] },
  amountSub: { textAlign: 'center', color: C.primary, fontWeight: '800', fontSize: 17, marginBottom: 8 },

  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 14 },
  chipAdd: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderColor: C.primarySoft, backgroundColor: C.primarySoft, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 14 },
  chipT: { fontSize: 13, fontWeight: '700', color: C.ink },
  // A pill that opens its list in a sheet (account, goal). Deliberately the same
  // vertical metrics as `chip`: the two sit side by side in the Add screen's
  // picker row, and any difference in height moved the whole form up or down
  // when you switched transaction type.
  pickerPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14 },

  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4, marginTop: 14, marginBottom: 6, ...shadow.sm },
  noteInput: { flex: 1, fontSize: 14.5, color: C.ink, paddingVertical: 12, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8, marginTop: 8, marginBottom: 4 },
  metaNote: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 12, borderWidth: 1, borderColor: C.line },
  metaNoteInput: { flex: 1, fontSize: 13.5, color: C.ink, paddingVertical: 9, fontWeight: '600' },

  keys: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 6 },
  key: { width: '23%', backgroundColor: C.card, paddingVertical: 12, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 7, borderWidth: 1, borderColor: C.line },
  keyOp: { backgroundColor: tint(C.primary, '12') },
  keyT: { fontSize: 22, fontWeight: '600', color: C.ink },
  calcBottom: { flexDirection: 'row', gap: 10 },
  calcClear: { width: '23%', backgroundColor: C.card, paddingVertical: 12, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  calcClearT: { fontSize: 20, fontWeight: '700', color: C.muted },
  calcEq: { flex: 1, backgroundColor: C.primary, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  calcEqT: { fontSize: 24, fontWeight: '800', color: '#fff' },
  calcBackdrop: { flex: 1, backgroundColor: 'rgba(24,22,40,0.4)' },
  calcPanel: { backgroundColor: C.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 26 },
  calcHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  calcLabel: { fontSize: 13, fontWeight: '700', color: C.muted },
  calcDone: { fontSize: 15, fontWeight: '800', color: C.primary },
  calcExpr: { fontSize: 34, fontWeight: '800', color: C.ink, textAlign: 'right', letterSpacing: -1, marginTop: 8 },
  calcResult: { fontSize: 14, fontWeight: '700', color: C.primary, textAlign: 'right', minHeight: 18, marginBottom: 8 },

  gBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 18, paddingVertical: 17, paddingHorizontal: 28 },
  gBtnT: { color: '#fff', fontSize: 16, fontWeight: '800' },
  lightBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 20 },
  lightBtnT: { color: C.primary, fontSize: 15, fontWeight: '800' },

  empty: { alignItems: 'center', paddingVertical: 26, paddingHorizontal: 20 },
  emptyIc: { width: 64, height: 64, borderRadius: 22, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 16.5, fontWeight: '800', color: C.ink },
  emptySub: { fontSize: 13.5, color: C.muted, fontWeight: '500', textAlign: 'center', marginTop: 6, lineHeight: 20 },

  stat: { borderRadius: 24, padding: 22, marginTop: 6, overflow: 'hidden' },
  statLabel: { color: 'rgba(255,255,255,0.92)', fontSize: 13, fontWeight: '600' },
  statBig: { color: '#fff', fontSize: 34, fontWeight: '800', marginTop: 4, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  statSub: { color: 'rgba(255,255,255,0.82)', fontSize: 12.5, fontWeight: '600', marginTop: 4 },

  tcTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  tcName: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  tcAmt: { fontSize: 13.5, fontWeight: '800', color: C.ink },

  txnRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  txnIc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  recordCard: { backgroundColor: C.card, borderRadius: radii.lg, paddingHorizontal: 14, paddingVertical: 4, marginBottom: 10 },
  txnName: { fontSize: 14, fontWeight: '700', color: C.ink },
  // explicit lineHeight so every sub-line under a record — the note, the goal,
  // the account — occupies the same height and stacks evenly when it wraps
  txnDate: { fontSize: 12, lineHeight: 16, color: C.muted, fontWeight: '500', marginTop: 2 },
  txnAmt: { fontSize: 14.5, fontWeight: '800', fontVariant: ['tabular-nums'] },

  setRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 4 },
  setIc: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  setLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: C.ink },
  setValue: { fontSize: 14, fontWeight: '700', color: C.muted },
  setDivider: { height: 1, backgroundColor: C.line, marginLeft: 55 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card },
  histMonth: { fontSize: 14, fontWeight: '800', color: C.ink },
  histSub: { fontSize: 11.5, fontWeight: '600', color: C.muted, marginTop: 1 },
  histAmt: { fontSize: 14.5, fontWeight: '800', color: C.ink },
  histIconBtn: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  savTotLabel: { fontSize: 11.5, fontWeight: '800', color: C.muted, letterSpacing: 0.4 },
  savTotDelta: { fontSize: 12.5, fontWeight: '800', color: C.positive },
  savTotBig: { fontSize: 30, fontWeight: '800', color: C.ink, marginTop: 2, letterSpacing: -0.5 },
  savBar: { flexDirection: 'row', height: 10, borderRadius: 6, overflow: 'hidden', marginTop: 12, backgroundColor: C.line },
  // columnGap/rowGap separately: a plain `gap` would put the same 10px between
  // wrapped lines as between neighbours, which reads as a much looser block.
  savLegend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6, marginTop: 10 },
  // No fixed column width. Pinning each item to half the row forced a two-column
  // grid, and a long goal name or a big figure then overflowed its box straight
  // into the neighbour. Items are now as wide as their content and wrap to the
  // next line when they stop fitting; maxWidth only stops a single very long one
  // from running past the card.
  savLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  savLegendT: { fontSize: 12, fontWeight: '700', color: C.ink },
  footNote: { textAlign: 'center', color: C.faint, fontSize: 12, fontWeight: '600', marginTop: 22 },

  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,22,40,0.42)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 34 },
  handleZone: { alignItems: 'center', paddingTop: 4, paddingBottom: 2 },
  handle: { width: 42, height: 5, borderRadius: 999, backgroundColor: C.line, alignSelf: 'center', marginBottom: 18 },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  sheetSub: { fontSize: 13.5, color: C.muted, fontWeight: '500', marginTop: 4 },

  bigInput: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 22 },
  bigInputCur: { fontSize: 24, fontWeight: '700', color: C.muted, marginRight: 6 },
  bigInputField: { fontSize: 44, fontWeight: '800', color: C.ink, minWidth: 120, textAlign: 'center', padding: 0, letterSpacing: -1 },

  fieldLabel: { fontSize: 12.5, fontWeight: '700', color: C.muted, marginTop: 18, marginBottom: 8 },
  // bordered as well as filled: on a card the fill alone reads as an input, but
  // on a page whose background is the same colour it would vanish
  field: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.bg, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 15, paddingVertical: 14, fontSize: 15, fontWeight: '600', color: C.ink },
  fieldInline: { flex: 1, fontSize: 15, fontWeight: '700', color: C.ink, padding: 0 },

  iconPick: { width: 50, height: 50, borderRadius: 15, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  swatchRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  swatch: { width: 34, height: 34, borderRadius: 999 },
  swatchOn: { borderWidth: 3, borderColor: '#fff', ...shadow.sm },

  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 15, marginTop: 6 },
  deleteT: { color: C.danger, fontWeight: '700', fontSize: 14.5 },
  errText: { color: C.danger, fontSize: 12, fontWeight: '600', marginTop: 6, marginLeft: 4 },
  fallback: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36 },
  fallbackTitle: { fontSize: 19, fontWeight: '800', color: C.ink, marginTop: 14 },
  fallbackSub: { fontSize: 14, color: C.muted, fontWeight: '500', textAlign: 'center', marginTop: 8, lineHeight: 21 },
  fallbackReset: { color: C.danger, fontWeight: '700', fontSize: 14 },
  // Two per row, wrapping. 48.5% twice leaves 3% between them, which is why the
  // grid uses justifyContent: 'space-between' and no columnGap — a percentage
  // width plus a pixel gap overflows on a narrow screen and drops to one card
  // per row.
  goalCard: { width: '48.5%', backgroundColor: C.card, borderRadius: 20, padding: 16 },
  goalIc: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  goalName: { fontSize: 14, fontWeight: '700', color: C.ink },
  goalSub: { fontSize: 12.5, color: C.ink, fontWeight: '700', marginTop: 3 },
  goalPct: { fontSize: 11, fontWeight: '800', marginTop: 8 },
  recSub: { fontSize: 11.5, color: C.muted, fontWeight: '600', marginTop: 2 },
  monthBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2, marginBottom: 14 },
  monthBtn: { width: 34, height: 34, borderRadius: 11, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', ...shadow.sm },
  monthLabel: { fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
  monthLabelBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 4 },
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, marginTop: 16, marginBottom: 14 },
  yearLabel: { fontSize: 17, fontWeight: '800', color: C.ink, minWidth: 70, textAlign: 'center' },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  monthCell: { width: '23%', paddingVertical: 14, borderRadius: 14, backgroundColor: C.bg, alignItems: 'center', marginBottom: 10 },
  monthCellOn: { backgroundColor: C.primary },
  monthCellT: { fontSize: 13, fontWeight: '700', color: C.ink },
  centerBackdrop: { flex: 1, backgroundColor: 'rgba(24,22,40,0.45)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  centerCard: { width: '100%', maxWidth: 360, backgroundColor: C.card, borderRadius: 24, padding: 22, ...shadow.lg },
  dialogTitle: { fontSize: 19, fontWeight: '800', color: C.ink, letterSpacing: -0.3, textAlign: 'center' },
  dialogMsg: { fontSize: 14, color: C.inkSoft, fontWeight: '500', lineHeight: 20, textAlign: 'center', marginTop: 8 },
  dialogBtns: { marginTop: 22, gap: 10 },
  dialogRow: { flexDirection: 'row', gap: 10, marginTop: 22 },
  dialogBtn: { borderRadius: radii.md, paddingVertical: 15, alignItems: 'center', justifyContent: 'center' },
  dialogBtnT: { color: '#fff', fontSize: 15, fontWeight: '800' },
  dialogDanger: { backgroundColor: C.danger },
  dialogNeutral: { backgroundColor: C.line },
  dialogNeutralT: { color: C.inkSoft, fontSize: 15, fontWeight: '800' },
  legendRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  legendDot: { width: 10, height: 10, borderRadius: 3, marginRight: 9 },
  legendName: { flex: 1, fontSize: 12.5, fontWeight: '600', color: C.inkSoft },
  legendAmt: { fontSize: 12.5, fontWeight: '800', color: C.ink },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, marginHorizontal: 18, borderRadius: 14, paddingHorizontal: 14, ...shadow.sm },
  searchInput: { flex: 1, fontSize: 14.5, color: C.ink, fontWeight: '600', paddingVertical: 12 },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, marginTop: 12, marginBottom: 10 },
  filterChip: { paddingVertical: 7, paddingHorizontal: 16, borderRadius: 999, backgroundColor: C.card, ...shadow.sm },
  filterChipOn: { backgroundColor: C.primarySoft },
  filterChipT: { fontSize: 13, fontWeight: '700', color: C.muted },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg },
  welcomeIc: { width: 64, height: 64, borderRadius: 22, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  welcomeTitle: { fontSize: 20, fontWeight: '800', color: C.ink, textAlign: 'center' },
  welcomeSub: { fontSize: 14, color: C.muted, fontWeight: '500', textAlign: 'center', marginTop: 8, lineHeight: 21 },
  welcomeSkip: { color: C.muted, fontWeight: '700', fontSize: 14 },

  tabbar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 9, paddingBottom: Platform.OS === 'android' ? 14 : 28, paddingHorizontal: 10 },
  tab: { flex: 1, alignItems: 'center' },
  tabIcon: { paddingHorizontal: 16, paddingVertical: 5, borderRadius: 12, marginBottom: 3 },
  tabT: { fontSize: 10, fontWeight: '700' },
  fab: { width: 58, height: 58, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginTop: -20 },
});

type ThemeMode = 'system' | 'light' | 'dark';
let styles = makeStyles();
let activeScheme: 'light' | 'dark' = 'dark';
function ensureScheme(s: 'light' | 'dark') {
  if (activeScheme !== s) {
    applyScheme(s);
    styles = makeStyles();
    activeScheme = s;
  }
}
const ThemeCtx = createContext<{ mode: ThemeMode; setMode: (m: ThemeMode) => void; scheme: 'light' | 'dark' }>({
  mode: 'system',
  setMode: () => {},
  scheme: 'dark',
});

export { makeStyles, styles, ensureScheme, ThemeCtx };
export type { ThemeMode };

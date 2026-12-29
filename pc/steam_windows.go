//go:build windows

package main

import (
	"os"
	"path/filepath"
	"strconv"
	"syscall"
	"unsafe"
)

// Offline by default. A developer build may opt into the official DLL
// installed beside the executable under its own shipped Steam app ID.
type steamClient struct {
	stats                uintptr
	set, store, shutdown *syscall.LazyProc
}

func connectSteam() *steamClient {
	if os.Getenv("SHAMAL_STEAM") != "1" {
		return nil
	}
	want, err := strconv.ParseUint(os.Getenv("SHAMAL_APP_ID"), 10, 32)
	if err != nil || want == 0 || strconv.FormatUint(want, 10) != os.Getenv("SteamAppId") {
		return nil
	}
	exe, err := os.Executable()
	if err != nil {
		return nil
	}
	lib := syscall.NewLazyDLL(filepath.Join(filepath.Dir(exe), "steam_api64.dll"))
	start := lib.NewProc("SteamAPI_Init")
	api := lib.NewProc("SteamAPI_SteamUserStats_v013")
	if api.Find() != nil {
		api = lib.NewProc("SteamAPI_SteamUserStats_v012")
	}
	s := &steamClient{
		set:      lib.NewProc("SteamAPI_ISteamUserStats_SetAchievement"),
		store:    lib.NewProc("SteamAPI_ISteamUserStats_StoreStats"),
		shutdown: lib.NewProc("SteamAPI_Shutdown")}
	for _, fn := range []*syscall.LazyProc{start, api, s.set, s.store, s.shutdown} {
		if fn.Find() != nil {
			return nil
		}
	}
	if ok, _, _ := start.Call(); ok&255 == 0 {
		return nil
	}
	s.stats, _, _ = api.Call()
	if s.stats == 0 {
		s.shutdown.Call()
		return nil
	}
	return s
}
func (s *steamClient) award(key string) bool {
	switch key {
	case "EXPEDITION_MOREEB", "EXPEDITION_QUARTER", "EXPEDITION_FESTIVAL", "EXPEDITION_CANYON", "EXPEDITION_STORM":
	default:
		return false
	}
	name, _ := syscall.BytePtrFromString(key)
	ok, _, _ := s.set.Call(s.stats, uintptr(unsafe.Pointer(name)))
	if ok&255 == 0 {
		return false
	}
	ok, _, _ = s.store.Call(s.stats)
	return ok&255 != 0
}

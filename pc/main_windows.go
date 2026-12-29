//go:build windows

package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"unsafe"

	webview "github.com/jchv/go-webview2"
)

//go:embed game.html
var game []byte

func run() error {
	base, err := os.UserCacheDir()
	if err != nil {
		return err
	}
	base = filepath.Join(base, "Shamal", "Desktop")
	if err = os.MkdirAll(base, 0700); err != nil {
		return err
	}
	// Keep the document URL and the webview profile stable between versions.
	target := filepath.Join(base, "Shamal.html")
	temp, err := os.CreateTemp(base, "game_*.html")
	if err != nil {
		return err
	}
	defer os.Remove(temp.Name())
	_, err = temp.Write(game)
	closeErr := temp.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	if err = os.Rename(temp.Name(), target); err != nil {
		return err
	}
	game = nil
	w := webview.NewWithOptions(webview.WebViewOptions{
		AutoFocus: true, DataPath: filepath.Join(base, "Profile"),
		WindowOptions: webview.WindowOptions{Title: "Shamal   /   Dune Bash", Width: 1280, Height: 760, Center: true},
	})
	if w == nil {
		return fmt.Errorf("Install Microsoft Edge WebView2 Runtime and try again.")
	}
	defer w.Destroy()
	w.SetSize(800, 480, webview.HintMin)
	dest := (&url.URL{Scheme: "file", Path: "/" + filepath.ToSlash(target)}).String()
	if steam := connectSteam(); steam != nil {
		defer steam.shutdown.Call()
		name, _ := json.Marshal(dest)
		err = w.Bind("recordShamalMedal", steam.award)
		if err != nil {
			return err
		}
		w.Init("if (self===top && location.href.split('?')[0]===" + string(name) + ")window.shamalPC={award:k=>window.recordShamalMedal(k).catch(()=>false)}")
	}
	w.Navigate(dest)
	w.Run()
	return nil
}

func main() {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if err := run(); err != nil {
		msg, _ := syscall.UTF16PtrFromString(strings.ReplaceAll(err.Error(), "\x00", ""))
		title, _ := syscall.UTF16PtrFromString("Shamal")
		syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(msg)), uintptr(unsafe.Pointer(title)), 16)
	}
}

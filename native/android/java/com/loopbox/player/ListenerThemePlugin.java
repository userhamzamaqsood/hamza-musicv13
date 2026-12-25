package com.loopbox.player;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;

@CapacitorPlugin(name="ListenerTheme")
public class ListenerThemePlugin extends Plugin {
    private static final String[] THEMES={"lime","midnight","amoled","purple","ocean","forest","sunset","rose","light"};
    private static String validated(String input){for(String name:THEMES)if(name.equals(input))return name;return "lime";}
    private ComponentName alias(String t){return new ComponentName(getContext(),"com.loopbox.player.Launcher_"+t);}
    @PluginMethod public void setTheme(PluginCall call) {
        final String theme=validated(call.getString("theme","lime"));
        try {
            PackageManager pm=getContext().getPackageManager();
            if(Build.VERSION.SDK_INT>=33) {
                ArrayList<PackageManager.ComponentEnabledSetting> changes=new ArrayList<>();
                for(String t:THEMES){
                    int desired=theme.equals(t)?PackageManager.COMPONENT_ENABLED_STATE_ENABLED:PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
                    int old=pm.getComponentEnabledSetting(alias(t));
                    if(old==desired || old==PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && ((theme.equals(t)&&t.equals("lime"))||(!theme.equals(t)&&!t.equals("lime"))))continue;
                    changes.add(new PackageManager.ComponentEnabledSetting(alias(t),desired,PackageManager.DONT_KILL_APP));
                }
                if(!changes.isEmpty())pm.setComponentEnabledSettings(changes);
            } else {
                if(pm.getComponentEnabledSetting(alias(theme))!=PackageManager.COMPONENT_ENABLED_STATE_ENABLED)
                    pm.setComponentEnabledSetting(alias(theme),PackageManager.COMPONENT_ENABLED_STATE_ENABLED,PackageManager.DONT_KILL_APP);
                for(String t:THEMES)if(!theme.equals(t)&&pm.getComponentEnabledSetting(alias(t))!=PackageManager.COMPONENT_ENABLED_STATE_DISABLED)
                    pm.setComponentEnabledSetting(alias(t),PackageManager.COMPONENT_ENABLED_STATE_DISABLED,PackageManager.DONT_KILL_APP);
            }
            getContext().getSharedPreferences("listener_theme",Context.MODE_PRIVATE).edit().putString("theme",theme).apply();
            JSObject result=new JSObject();result.put("theme",theme);call.resolve(result);
        }catch(Exception e){call.reject("Theme icon could not be updated",e);}
    }
}

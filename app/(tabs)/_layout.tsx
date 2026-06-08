/**
 * Tab Layout — 4-Tab Navigation (Stitch-Accurate)
 *
 * Per Stitch "Triage Home" bottom nav:
 * - 4 tabs: HOME, DIGEST, HISTORY, SETTINGS
 * - SVG line icons (Material Symbols recreations)
 * - Active: primary (black) text + 2px top border
 * - Inactive: on-surface-variant
 * - Background: background/95 (light)
 * - Labels: label-caps (JetBrains Mono 10px/700)
 */

import React from 'react';
import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { colors, typography } from '@/constants/DesignTokens';
import { HomeIcon, DigestIcon, HistoryIcon, SettingsIcon } from '@/components/triage/Icons';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarLabelStyle: styles.tabLabel,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'HOME',
          tabBarIcon: ({ color, focused }) => (
            <View style={focused ? styles.activeTab : undefined}>
              <HomeIcon size={24} color={color} fill={focused} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="digest"
        options={{
          title: 'DIGEST',
          tabBarIcon: ({ color, focused }) => (
            <View style={focused ? styles.activeTab : undefined}>
              <DigestIcon size={24} color={color} fill={focused} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'HISTORY',
          tabBarIcon: ({ color }) => (
            <HistoryIcon size={24} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'SETTINGS',
          tabBarIcon: ({ color }) => (
            <SettingsIcon size={24} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.outlineVariant30,
    height: 64,
    paddingBottom: 8,
    paddingTop: 8,
  },
  tabLabel: {
    fontFamily: 'JetBrainsMono_700Bold',
    fontSize: 10,
    letterSpacing: 0.88,
    marginTop: 2,
  },
  activeTab: {
    borderTopWidth: 2,
    borderTopColor: colors.primary,
    paddingTop: 4,
  },
});

import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { RootStackParamList } from './types';
import ScannerScreen from './ScannerScreen';
import TilePreviewScreen from './TilePreviewScreen';
import UploadStatusScreen from './UploadStatusScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <NavigationContainer>
      <StatusBar style="light" />
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: '#0A0A0A' },
        }}
      >
        <Stack.Screen name="Scanner" component={ScannerScreen} />
        <Stack.Screen name="TilePreview" component={TilePreviewScreen} />
        <Stack.Screen name="UploadStatus" component={UploadStatusScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}